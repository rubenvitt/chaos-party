import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { FLIESEN, FLIESEN_RULES as R, FliesenLogic, type FliesenEvent } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1]) =>
  new FliesenLogic(slots, createMinigameRng(3), 44_000);

/** Hüpft `hops` Fliesen weit in eine Richtung und bleibt stehen. */
function hop(logic: FliesenLogic, slot: Slot, x: number, y: number, hops: number): FliesenEvent[] {
  const events: FliesenEvent[] = [];
  logic.steer(slot, x, y);
  for (let step = 0; step < 600 && hops > 0; step++) {
    const news = logic.step(STEP);
    events.push(...news);
    if (news.some((event) => event.type === 'flip')) hops--;
    if (hops === 0) logic.steer(slot, 0, 0);
  }
  return events;
}

describe('Wendefliesen', () => {
  it('drei in einer Reihe rasten ein und zählen doppelt', () => {
    const logic = make();
    const start = logic.hopper(1)?.cell ?? 0;
    const events = hop(logic, 1, 1, 0, 2);
    expect(events).toContainEqual({ type: 'lock', slot: 1, cells: [start, start + 1, start + 2] });
    logic.step(STEP);
    expect(logic.board.entries()[0]?.score).toBeGreaterThanOrEqual(3 * R.fixedValue);
  });

  it('die eigene lose Fliese klappt wieder weg, eine eingerastete bleibt', () => {
    const logic = make();
    const start = logic.hopper(1)?.cell ?? 0;
    logic.floor.owners.fill(0);
    logic.floor.claim(start + 1, 1);
    hop(logic, 1, 1, 0, 1);
    expect(logic.floor.at(start + 1)).toBe(0);
    const other = make([1, 2]);
    const cell = other.hopper(1)?.cell ?? 0;
    other.floor.claim(cell + 1, 2);
    other.locked[cell + 1] = true;
    other.steer(1, 1, 0);
    for (let t = 0; t < 0.6; t += STEP) other.step(STEP);
    expect(other.floor.at(cell + 1)).toBe(2);
  });

  it('nach vier Runden ist Schluss, Punkte aus früheren bleiben', () => {
    const logic = make([1, 2]);
    hop(logic, 1, 1, 0, 2);
    const seen: number[] = [];
    let least = 0;
    for (let step = 0; step < 60 * 50 && !logic.finished; step++) {
      for (const event of logic.step(STEP)) if (event.type === 'round') seen.push(event.round);
      const score = logic.board.entries()[0]?.score ?? 0;
      expect(score).toBeGreaterThanOrEqual(least);
      if (logic.pausing) least = score;
    }
    expect(seen).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect(logic.locked).toHaveLength(FLIESEN.size);
  });
});
