import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PLACES, SCHATTEN_RULES as R, SchattenLogic, THINGS } from './logic.ts';

const STEP = 1 / 60;

function until(logic: SchattenLogic, phase: string): void {
  while (logic.rounds.phase !== phase && !logic.finished) logic.step(STEP);
}
/** Hält die Lampe eine ganze Fragezeit lang auf ein Ding. */
function shine(logic: SchattenLogic, aims: Partial<Record<1 | 2, number>>): void {
  while (logic.rounds.phase === 'fragen') {
    for (const slot of [1, 2] as const) {
      const thing = aims[slot];
      const torch = logic.torch(slot);
      if (torch && thing !== undefined) Object.assign(torch, logic.placeOf(thing));
    }
    logic.step(STEP);
  }
}

describe('Schattenraten', () => {
  it('sechs verschiedene Dinge, alle Doppelgänger sind dabei', () => {
    const logic = new SchattenLogic([1, 2], createMinigameRng(4), 55_000);
    for (let round = 0; round < R.rounds; round++) {
      until(logic, 'fragen');
      expect(new Set(logic.shelf).size).toBe(PLACES.length);
      const twin = THINGS[logic.right]?.twin;
      for (const [thing, entry] of THINGS.entries()) {
        if (entry.twin === twin) expect(logic.shelf).toContain(thing);
      }
      until(logic, 'loesen');
      until(logic, 'zeigen');
    }
  });

  it('Licht auf dem richtigen Ding zählt erst beim Auflösen', () => {
    const logic = new SchattenLogic([1, 2], createMinigameRng(4), 55_000);
    until(logic, 'fragen');
    const wrong = logic.shelf.find((thing) => thing !== logic.right) ?? 0;
    shine(logic, { 1: logic.right, 2: wrong });
    expect(logic.board.get(1)).toBe(Math.round(R.askS * R.rate));
    expect(logic.board.get(2)).toBe(0);
  });

  it('zwei Lampen auf demselben Ding teilen sich die Punkte', () => {
    const logic = new SchattenLogic([1, 2], createMinigameRng(4), 55_000);
    until(logic, 'fragen');
    shine(logic, { 1: logic.right, 2: logic.right });
    expect(logic.board.get(1)).toBe(logic.board.get(2));
    expect(logic.board.get(1)).toBe(Math.round((R.askS * R.rate) / 2));
  });

  it('ab der zweiten Runde tauschen zwei Dinge den Platz', () => {
    const logic = new SchattenLogic([1, 2], createMinigameRng(7), 55_000);
    until(logic, 'fragen');
    until(logic, 'loesen');
    until(logic, 'fragen');
    const before = [...logic.shelf];
    while (!logic.swap) logic.step(STEP);
    const moved = before.filter((thing, n) => logic.shelf[n] !== thing);
    expect(moved).toHaveLength(2);
    expect([...logic.shelf].sort()).toEqual(before.sort());
  });
});
