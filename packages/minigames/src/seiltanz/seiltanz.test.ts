import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SEILTANZ_RULES as R, SeilLogic, type SeilEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new SeilLogic([1, 2, 3], createMinigameRng(8), 50_000);
  const [me, runner, stander] = logic.dancers;
  if (!me || !runner || !stander) throw new Error('Tänzer fehlt');
  return { logic, me, runner, stander };
}
function run(logic: SeilLogic, seconds: number): SeilEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Seiltanz', () => {
  it('nur nach vorn geht es voran, und das Seil gibt keinen Halt', () => {
    const { logic, me, stander } = game();
    logic.setStick(1, 0, 1);
    logic.setStick(3, 0, -1);
    run(logic, 1);
    expect(me.distance).toBeGreaterThan(1);
    expect(stander.distance).toBe(0);
    Object.assign(stander, { lean: 0.5, rate: 0 });
    run(logic, 0.4);
    expect(stander.lean).toBeGreaterThan(0.55);
  });

  it('eine Welle trifft Laufende hart, Stehende kaum, den Rüttler ein bisschen', () => {
    const { logic, me, runner, stander } = game();
    logic.setStick(2, 0, 1);
    run(logic, R.graceS + 0.1);
    for (const who of [me, runner, stander]) Object.assign(who, { lean: 0, rate: 0 });
    expect(logic.shake(1)?.type).toBe('shake');
    expect(logic.shake(1)).toBeNull();
    const rates: number[] = [];
    for (let n = 0; n < 60 && rates.length === 0; n++) {
      for (const who of [me, runner, stander]) Object.assign(who, { lean: 0, rate: 0 });
      const events = logic.step(STEP);
      if (events.length === 0) continue;
      expect(events).toEqual([
        { type: 'hit', slot: 2 },
        { type: 'braced', slot: 3 },
      ]);
      rates.push(...[me, runner, stander].map(({ rate }) => Math.abs(rate)));
    }
    const [own = 0, hit = 0, braced = 0] = rates;
    expect(hit).toBeGreaterThan(4 * own);
    expect(hit).toBeGreaterThan(4 * braced);
  });

  it('wer kippt, baumelt eine Weile und klettert an derselben Stelle weiter', () => {
    const { logic, me } = game();
    Object.assign(me, { distance: 10, lean: 0.98, rate: 2 });
    expect(run(logic, 0.1)).toContainEqual({ type: 'fall', slot: 1 });
    expect(logic.hangs(me)).toBe(true);
    logic.setStick(1, 0, 1);
    run(logic, 1);
    expect(me.distance).toBeCloseTo(10, 1);
    expect(run(logic, R.hangS)).toContainEqual({ type: 'climb', slot: 1 });
    expect(me.distance).toBeGreaterThan(10.1);
  });

  it('der Erste im Ziel beendet die Runde', () => {
    const { logic, me } = game();
    me.distance = R.course - 0.2;
    logic.setStick(1, 0, 1);
    expect(run(logic, 1)).toContainEqual({ type: 'finish', slot: 1 });
    expect(logic.finished).toBe(true);
    expect(logic.board.get(1)).toBe(R.course);
  });
});
