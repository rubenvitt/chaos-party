import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { MEHL_RULES as R, MehlLogic, type MehlEvent } from './logic.ts';

const STEP = 1 / 60;

function game(fill = 0) {
  const logic = new MehlLogic([1, 2], createMinigameRng(2), 40_000);
  const me = logic.miller(1);
  if (!me) throw new Error('Platz fehlt');
  me.fill = fill;
  return { logic, me };
}
function wait(logic: MehlLogic, seconds: number) {
  const events: MehlEvent[] = [];
  const until = logic.clock.time + seconds;
  while (!logic.finished && logic.clock.time < until - 1e-9) events.push(...logic.step(STEP));
  return events.filter(({ type }) => type !== 'gear');
}
const tie = (logic: MehlLogic) => {
  logic.press(1);
  return wait(logic, R.tapS + R.tieS + 0.05);
};

describe('Mühlrad-Mehl', () => {
  it('kurz gedrückt mahlt, je schneller das Rad, desto mehr', () => {
    const portion = (gear: 0 | 2) => {
      const { logic, me } = game();
      logic.gear = gear;
      wait(logic, 0.5);
      logic.press(1);
      wait(logic, 0.05);
      expect(logic.release(1)?.type).toBe('grind');
      return me.fill;
    };
    expect(portion(2)).toBeGreaterThan(portion(0) * 1.5);
  });

  it('lang gedrückt bindet den Sack zu, pralle Säcke bringen extra', () => {
    const normal = game(70);
    expect(tie(normal.logic)).toEqual([{ type: 'tie', slot: 1, amount: 70 }]);
    const plump = game(97);
    const [event] = tie(plump.logic);
    expect(event?.amount).toBeGreaterThanOrEqual(R.plumpFrom + R.plumpBonus);
    expect(plump.me.fill).toBe(0);
  });

  it('über 100 platzt der Sack und die Person muss fegen', () => {
    const { logic, me } = game(99);
    logic.gear = 2;
    wait(logic, 0.4);
    logic.press(1);
    expect(logic.release(1)).toEqual({ type: 'burst', slot: 1 });
    expect(me.fill).toBe(0);
    logic.press(1);
    expect(me.pressedAt).toBeNull();
    expect(logic.board.get(1)).toBe(0);
  });

  it('volle Säcke rieseln, fast leere nimmt der Müller nicht', () => {
    const full = game(95);
    wait(full.logic, 2);
    expect(full.me.fill).toBeLessThan(85);
    expect(full.me.fill).toBeGreaterThan(R.trickleFrom);
    const light = game(R.minKg - 5);
    expect(tie(light.logic)).toEqual([{ type: 'light', slot: 1 }]);
    expect(light.me.fill).toBe(R.minKg - 5);
  });

  it('wer zuerst genug hat, beendet das Rennen', () => {
    const { logic } = game(80);
    logic.board.add(1, R.goal - 50);
    expect(tie(logic).at(-1)?.type).toBe('goal');
    expect(logic.finished).toBe(true);
    expect(logic.winner).toBe(1);
  });
});
