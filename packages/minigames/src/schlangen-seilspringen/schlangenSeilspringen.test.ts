import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SEIL_RULES as R, SeilLogic, type SeilEvent } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;

function until(logic: SeilLogic, at: number) {
  const events: SeilEvent[] = [];
  while (logic.clock.time < at) events.push(...logic.step(STEP));
  return events;
}

const game = (seed = 5) => new SeilLogic([1, 2], createMinigameRng(seed), 35_000);

/** Absprung, dessen höchster Punkt auf den Durchschwung fällt. */
const jumpAt = (logic: SeilLogic) => logic.passAt - R.airS / 2 + LAG;

describe('Schlangen-Seilspringen', () => {
  it('ein genauer Sprung zählt doppelt, Stehenbleiben heißt stolpern', () => {
    const logic = game();
    const pass = logic.passAt;
    until(logic, jumpAt(logic));
    logic.jump(1);
    const events = until(logic, pass + 0.3);
    expect(events).toContainEqual(expect.objectContaining({ type: 'clear', perfect: true }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'trip', who: logic.jumper(2) }));
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([2, 0]);
    // Wer liegt, kann nicht gleich wieder springen.
    expect(logic.jump(2)).toBeNull();
  });

  it('eine Finte verschiebt den Durchschwung; wer wartet, bekommt mehr', () => {
    const logic = game();
    while (logic.turn.pauseS === 0) logic.step(STEP);
    const { from, spinS, pauseS } = logic.turn;
    expect(logic.passAt).toBeCloseTo(from + spinS + pauseS);
    until(logic, from + spinS / 2 + pauseS / 2);
    expect(logic.paused).toBe(true);
    expect(logic.angle).toBe(0.5);
    const pass = logic.passAt;
    const before = logic.board.get(1);
    until(logic, jumpAt(logic));
    logic.jump(1);
    until(logic, pass + 0.3);
    expect(logic.board.get(1) - before).toBe(2 + R.feintBonus);
  });

  it('nie zwei Finten nacheinander, und die Schlange wird schneller', () => {
    const logic = game(9);
    const turns = [logic.turn];
    while (!logic.finished) {
      logic.step(STEP);
      if (turns.at(-1) !== logic.turn) turns.push(logic.turn);
    }
    expect(turns.some((turn) => turn.pauseS > 0)).toBe(true);
    for (const [n, turn] of turns.entries()) {
      if (turn.pauseS > 0) expect(turns[n + 1]?.pauseS ?? 0).toBe(0);
    }
    expect(turns.at(-1)?.spinS).toBeLessThan(R.slowS * 0.7);
  });
});
