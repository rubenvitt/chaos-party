import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { TUG_RULES as R, TugLogic } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new TugLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: TugLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Bis zum nächsten Schlag laufen und dort drücken lassen. */
function beat(logic: TugLogic, act: () => void) {
  const next = logic.beats[0]?.at ?? 0;
  run(logic, next - logic.clock.time);
  act();
  return run(logic, R.judgeS + 0.05);
}

describe('Pudding-Tauziehen', () => {
  it('ziehen beide im Takt, wandert das Seil zu ihnen', () => {
    const logic = make();
    beat(logic, () => {
      logic.press(1, 'a');
      logic.press(4, 'a');
    });
    expect(logic.rope).toBeLessThan(-0.3);
    expect(logic.sides).toEqual([2 * R.pull[2], 0]);
  });

  it('einstemmen hält einen Zug auf und bringt nur beim goldenen Schlag Punkte', () => {
    const logic = make();
    const pullAndHold = () => {
      logic.press(1, 'a');
      logic.press(2, 'b');
    };
    beat(logic, pullAndHold);
    expect(logic.rope).toBeCloseTo(0, 5);
    expect(logic.board.get(2)).toBe(0);
    while (!logic.beats[0]?.gold) beat(logic, () => undefined);
    beat(logic, pullAndHold);
    expect(logic.board.get(2)).toBe(R.goldPull[2]);
  });

  it('wer daneben drückt, rutscht aus und kann kurz nicht greifen', () => {
    const logic = make();
    run(logic, R.startS / 2);
    expect(logic.press(1, 'a')?.type).toBe('slip');
    expect(logic.press(1, 'a')).toBeNull();
    run(logic, R.slipS + 0.05);
    expect(logic.slips(1)).toBe(false);
  });

  it('ist das Seil ganz drüben, landet die andere Seite im Pudding', () => {
    const logic = make();
    logic.rope = 0.95;
    const events = beat(logic, () => logic.press(3, 'a'));
    expect(events).toContainEqual({ type: 'dunk', side: 0 });
    expect(logic.sides[1]).toBe(R.dunk + R.pull[2]);
    run(logic, R.pauseS + 0.1);
    expect([logic.wet, logic.rope]).toEqual([null, 0]);
  });
});
