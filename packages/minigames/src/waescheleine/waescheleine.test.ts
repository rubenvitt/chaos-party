import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { LEINE_RULES as R, LeineLogic } from './logic.ts';

const STEP = 1 / 60;
const LAG = 0.05;

const game = () => new LeineLogic([1, 2], createMinigameRng(8), 40_000);

/** Läuft, bis das nächste Stück `off` Sekunden nach dem Durchgang ist (samt Leitung). */
function meet(logic: LeineLogic, off = 0) {
  const piece = logic.pieces.find((entry) => entry.passedAt === null);
  if (!piece) throw new Error('keine Wäsche');
  while (piece.passedAt === null || logic.clock.time < piece.passedAt + LAG + off) logic.step(STEP);
  return piece;
}

describe('Wäscheleine im Wind', () => {
  it('klammert das Stück unter der Klammer, genau zählt einen Punkt mehr', () => {
    const logic = game();
    const piece = meet(logic);
    expect(logic.clip(1)).toMatchObject({ type: 'clip', grade: 'perfect', piece });
    expect(logic.board.get(1)).toBe(R.worth[piece.kind] + 1);
    while (logic.clock.time < (piece.passedAt ?? 0) + LAG + 0.16) logic.step(STEP);
    expect(logic.clip(2)).toMatchObject({ type: 'clip', grade: 'good' });
    expect(logic.board.get(2)).toBe(R.worth[piece.kind]);
  });

  it('ein Griff ins Leere sperrt die Klammer kurz, jedes Stück zählt nur einmal', () => {
    const logic = game();
    expect(logic.clip(2)).toEqual({ type: 'empty', slot: 2 });
    expect(logic.clip(2)).toBeNull();
    const piece = meet(logic);
    logic.clip(1);
    const points = logic.board.get(1);
    expect(logic.clip(1)).toEqual({ type: 'empty', slot: 1 });
    expect(logic.board.get(1)).toBe(points);
    expect(logic.peg(1)?.caught).toEqual([{ id: piece.id, kind: piece.kind }]);
  });

  it('eine Böe ändert das Tempo mitten im Flug', () => {
    const logic = game();
    const winds = new Set([logic.wind]);
    for (let i = 0; i < 20 * 60; i++) {
      const before = logic.wind;
      const events = logic.step(STEP);
      if (logic.wind !== before) expect(events).toContainEqual({ type: 'gust', wind: logic.wind });
      winds.add(logic.wind);
    }
    expect([...winds].sort()).toEqual([...R.winds]);
  });
});
