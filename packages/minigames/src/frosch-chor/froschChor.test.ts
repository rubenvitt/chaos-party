import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FROSCH_RULES as R, FroschLogic } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;

function until(logic: FroschLogic, at: number) {
  const events = [];
  while (logic.clock.time < at) events.push(...logic.step(STEP));
  return events;
}

/** Nächster Ton, der `fits` erfüllt (läuft bis er unterwegs ist). */
function tone(logic: FroschLogic, fits: (long: boolean, last: boolean) => boolean) {
  for (;;) {
    const found = logic.tones.find(
      (entry) => entry.at > logic.clock.time && fits(entry.until !== null, entry.last),
    );
    if (found) return found;
    if (logic.finished) throw new Error('kein passender Ton');
    logic.step(STEP);
  }
}

const game = () => new FroschLogic([1, 2], createMinigameRng(3), 40_000);

describe('Frosch-Chor', () => {
  it('kurzer Ton: genau zählt mehr als knapp, daneben macht heiser', () => {
    const logic = game();
    const first = tone(logic, (long) => !long);
    until(logic, first.at + LAG);
    expect(logic.press(1)).toMatchObject({ type: 'croak', perfect: true, long: false });
    until(logic, first.at + LAG + 0.15);
    expect(logic.press(2)).toMatchObject({ type: 'croak', perfect: false });
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([R.points.perfect, R.points.good]);
    expect(logic.press(1)).toEqual({ type: 'hoarse', slot: 1 });
  });

  it('langer Ton: Einsatz und Ausklang zählen je für sich', () => {
    const logic = game();
    const long = tone(logic, (isLong) => isLong);
    until(logic, long.at + LAG);
    logic.press(1);
    logic.press(2);
    const before = logic.board.get(1);
    until(logic, (long.until ?? 0) + LAG);
    expect(logic.release(1)).toEqual({ type: 'fade', slot: 1, perfect: true });
    expect(logic.board.get(1)).toBeGreaterThan(before);
    // Wer nicht loslässt, bekommt nur den Einsatz.
    const other = logic.board.get(2);
    expect(until(logic, (long.until ?? 0) + 0.5)).toContainEqual({
      type: 'fade',
      slot: 2,
      perfect: false,
    });
    expect(logic.board.get(2)).toBe(other);
  });

  it('das Solo geht an die hinterste Person mit genauem Schlusston und zählt dreifach', () => {
    const logic = game();
    const last = tone(logic, (long, isLast) => isLast && !long);
    logic.board.set(1, 50);
    logic.board.set(2, 10);
    until(logic, last.at + LAG);
    logic.press(1);
    logic.press(2);
    const events = until(logic, last.at + 1.6);
    expect(events).toContainEqual({ type: 'solo', slot: 2 });
    expect(logic.solo).toBe(2);
    const before = logic.board.get(2);
    const next = tone(logic, () => true);
    until(logic, next.at + LAG);
    logic.press(2);
    expect(logic.board.get(2) - before).toBe(R.points.perfect * R.soloFactor);
  });
});
