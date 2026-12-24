import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BLASEN_RULES as R, BlasenLogic, type Bubble } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new BlasenLogic([1, 2], createMinigameRng(5), 30_000);
  const me = logic.aimer(1);
  if (!me) throw new Error('Slot 1 fehlt');
  const put = (owner: Slot | null, options: Partial<Bubble> = {}): Bubble => {
    const base = { id: 900 + logic.bubbles.length, owner, size: 1, radius: 0.6, rise: 1 };
    const spot = { points: 2, baseX: me.x, phase: 0, bornAt: 0, x: me.x, y: me.y };
    const bubble: Bubble = { ...base, ...spot, ...options };
    logic.bubbles.push(bubble);
    return bubble;
  };
  return { logic, me, put };
}

describe('Seifenblasen-Platzer', () => {
  it('eigene und goldene Blasen geben ihre Punkte', () => {
    for (const owner of [1, null] as const) {
      const { logic, me, put } = game();
      const bubble = put(owner, { points: owner === null ? R.gold.points : 3 });
      expect(logic.poke(1)).toEqual({ type: 'pop', bubble, who: me });
      expect(logic.board.get(1)).toBe(owner === null ? 5 : 3);
      expect(logic.bubbles).not.toContain(bubble);
    }
  });

  it('eine fremde Blase schließt ein: kein Zielen, kein Pieksen', () => {
    const { logic, me, put } = game();
    const bubble = put(2);
    expect(logic.poke(1)).toEqual({ type: 'trapped', bubble, who: me });
    expect(logic.board.get(1)).toBe(0);
    logic.setStick(1, 1, 0);
    const x = me.x;
    logic.step(STEP);
    expect(me.x).toBe(x);
    put(1);
    expect(logic.poke(1)).toBeNull();
    while (logic.isTrapped(me)) logic.step(STEP);
    logic.step(STEP);
    expect(me.x).toBeGreaterThan(x);
  });

  it('überlappen Blasen, zählt die mit der näheren Mitte', () => {
    const { logic, me, put } = game();
    put(2, { x: me.x + 0.5 });
    const mine = put(1, { x: me.x + 0.1 });
    expect(logic.bubbleAt(me.x, me.y)).toBe(mine);
  });

  it('ins Leere pieksen kostet mehr Zeit als ein Treffer', () => {
    const { logic, me } = game();
    expect(logic.poke(1)).toEqual({ type: 'miss', who: me });
    expect(me.readyAt).toBe(R.missS);
    expect(logic.poke(1)).toBeNull();
    expect(R.missS).toBeGreaterThan(R.pokeCooldownS);
  });

  it('jeder Platz bekommt gleich viele Blasen (höchstens eine Runde Abstand)', () => {
    const logic = new BlasenLogic([1, 2, 3, 4], createMinigameRng(9), 30_000);
    const count = new Map<Slot | null, number>();
    while (!logic.finished) {
      for (const event of logic.step(STEP)) {
        if (event.type !== 'spawn') continue;
        const { owner } = event.bubble;
        count.set(owner, (count.get(owner) ?? 0) + 1);
      }
    }
    const each = ([1, 2, 3, 4] as const).map((slot) => count.get(slot) ?? 0);
    expect(Math.min(...each)).toBeGreaterThan(10);
    expect(Math.max(...each) - Math.min(...each)).toBeLessThanOrEqual(1);
    expect(count.get(null)).toBeGreaterThanOrEqual(3);
  });
});
