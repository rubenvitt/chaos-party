import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SPECHT_RULES as R, SpechtLogic } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;

function game() {
  return new SpechtLogic([1, 2], createMinigameRng(4), 42_000);
}

/** Bis zu diesem Zeitpunkt laufen lassen. */
function until(logic: SpechtLogic, at: number) {
  const events = [];
  while (logic.clock.time < at) events.push(...logic.step(STEP));
  return events;
}

/** Alle Noten der laufenden Phrase treffen; `off` = Zeitfehler. */
function drumAlong(logic: SpechtLogic, off = 0) {
  for (const [index, note] of logic.phrase.notes.entries()) {
    until(logic, logic.noteAt(index) + LAG + off);
    logic.press(1, note.kind);
  }
}

describe('Specht-Trommel', () => {
  it('eine fehlerlose Phrase zählt jede Note und den Bonus', () => {
    const logic = game();
    const count = logic.phrase.notes.length;
    drumAlong(logic);
    expect(logic.board.get(1)).toBe(count * R.points.perfect);
    const events = until(logic, logic.noteAt(count - 1) + 0.6);
    expect(events).toContainEqual({ type: 'clean', slot: 1 });
    expect(logic.board.get(1)).toBe(count * R.points.perfect + R.cleanBonus);
    expect(logic.board.get(2)).toBe(0);
  });

  it('knapp daneben zählt weniger, die falsche Art gibt Splitter und sperrt kurz', () => {
    const logic = game();
    const [first] = logic.phrase.notes;
    until(logic, logic.noteAt(0) + LAG + 0.15);
    expect(logic.press(1, first?.kind ?? 'a')).toMatchObject({ type: 'knock', grade: 'good' });
    const wrong = first?.kind === 'a' ? 'b' : 'a';
    expect(logic.press(2, wrong)).toEqual({ type: 'splinter', slot: 2 });
    expect(logic.press(2, first?.kind ?? 'a')).toBeNull();
    expect(logic.board.get(1)).toBe(R.points.good);
    expect(logic.board.get(2)).toBe(0);
  });

  it('Mitwippen beim Zuhören kostet nichts', () => {
    const logic = game();
    until(logic, logic.phrase.callAt + 0.2);
    expect(logic.press(1, 'a')).toBeNull();
    expect(logic.drummer(1)?.blockedUntil).toBe(0);
  });

  it('jede dritte Phrase ist golden, der Takt wird schneller', () => {
    const logic = game();
    const worth: number[] = [];
    const beats: number[] = [];
    for (let n = 0; n < 4; n++) {
      worth.push(logic.phrase.worth);
      beats.push(logic.phrase.beatS);
      while (logic.phrase.serial === n) logic.step(STEP);
    }
    expect(worth).toEqual([1, 1, R.golden.worth, 1]);
    expect(beats[3]).toBeLessThan(beats[0] ?? 0);
  });
});
