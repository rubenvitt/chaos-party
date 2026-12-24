import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KATZEN_RULES as R, KatzenLogic, type KatzenEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KatzenLogic([1, 2], createMinigameRng(2), 45_000);
  const [me, other] = logic.cats;
  if (!me || !other) throw new Error('Katze fehlt');
  for (const cat of logic.cats) cat.turnsAt = 99;
  return { logic, me, other };
}
function run(logic: KatzenLogic, seconds: number): KatzenEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Katzenbrett', () => {
  it('halten senkt die Seite, loslassen stellt das Brett wieder gerade', () => {
    const { logic, me } = game();
    logic.press(1, 'a', true);
    run(logic, 0.4);
    expect(me.tilt).toBe(-1);
    expect(me.at).toBeLessThan(0);
    logic.press(1, 'a', false);
    run(logic, 0.4);
    expect(me.tilt).toBe(0);
  });

  it('in der Mitte schnurrt die Katze dreimal so schnell wie am Rand', () => {
    const { logic, me, other } = game();
    for (let n = 0; n < 125; n++) {
      Object.assign(me, { at: 0, rate: 0 });
      Object.assign(other, { at: 0.6, rate: 0 });
      logic.step(STEP);
    }
    expect(logic.board.get(1)).toBe(Math.floor(2 * R.payMiddle));
    expect(logic.board.get(2)).toBe(1);
  });

  it('ein Fisch blubbert erst und zieht dann alle Katzen zu sich', () => {
    const { logic, me, other } = game();
    const early = run(logic, R.firstS + R.bubbleS - 0.05);
    expect(early.map(({ type }) => type)).toContain('bubbles');
    expect(me.at).toBe(0);
    const { fish } = logic;
    expect(run(logic, 0.5)).toContainEqual({ type: 'jump', side: fish?.side });
    expect(Math.sign(me.at)).toBe(fish?.side);
    expect(me.at).toBeCloseTo(other.at);
  });

  it('über die Kante geht es ins Wasser, danach liegt sie wieder in der Mitte', () => {
    const { logic, me } = game();
    Object.assign(me, { at: 0.97, rate: 3 });
    expect(run(logic, 0.05)).toContainEqual({ type: 'splash', slot: 1, side: 1 });
    const before = logic.board.get(1);
    run(logic, R.wetS - 0.2);
    expect(logic.board.get(1)).toBe(before);
    expect(run(logic, 0.3)).toContainEqual({ type: 'back', slot: 1 });
    expect(Math.abs(me.at)).toBeLessThan(R.middle);
  });
});
