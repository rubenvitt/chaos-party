import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { fillHeight, LITER_RULES as R, LiterLogic, radiusAt, VESSELS } from './logic.ts';

const STEP = 1 / 60;
const make = () => new LiterLogic([1, 2], createMinigameRng(3), 58_000);

function until(logic: LiterLogic, phase: string): void {
  while (logic.rounds.phase === phase && !logic.finished) logic.step(STEP);
  while (logic.rounds.phase !== phase && !logic.finished) logic.step(STEP);
}

describe('Ein Liter', () => {
  it('in jedem Gefäß steht ein Liter gleich hoch, der halbe aber überall woanders', () => {
    const halves = VESSELS.map((vessel) => {
      expect(fillHeight(vessel, R.goal)).toBeCloseTo(R.goalAt, 3);
      expect(fillHeight(vessel, R.brim)).toBeLessThanOrEqual(1);
      for (let share = 0; share <= 1; share += 0.05) {
        expect(radiusAt(vessel, share)).toBeGreaterThan(0.1);
      }
      return fillHeight(vessel, R.goal / 2);
    });
    expect(Math.max(...halves) - Math.min(...halves)).toBeGreaterThan(0.2);
  });

  it('nach dem Loslassen läuft der Hahn nach', () => {
    const logic = make();
    until(logic, 'fragen');
    logic.hold(1, true);
    for (let n = 0; n < 60; n++) logic.step(STEP);
    logic.hold(1, false);
    const glass = logic.glass(1);
    const before = glass?.ml ?? 0;
    for (let n = 0; n < 60; n++) logic.step(STEP);
    const after = (glass?.ml ?? 0) - before;
    expect(after).toBeGreaterThan(20);
    expect(after).toBeLessThan(90);
  });

  it('zu viel kostet mehr als zu wenig', () => {
    const logic = make();
    until(logic, 'fragen');
    Object.assign(logic.glass(1) ?? {}, { ml: R.goal - 100 });
    Object.assign(logic.glass(2) ?? {}, { ml: R.goal + 100 });
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(Math.round(R.points - 100 * R.perMl) + R.closest);
    expect(logic.board.get(2)).toBe(Math.round(R.points - 100 * R.over * R.perMl));
  });

  it('jede Form kommt dran, ein übervolles Gefäß läuft über', () => {
    const logic = make();
    const seen = new Set<number>();
    let brims = 0;
    logic.hold(1, true);
    while (!logic.finished) {
      brims += logic.step(STEP).filter(({ type }) => type === 'brim').length;
      if (logic.rounds.phase === 'fragen') seen.add(logic.vessel);
    }
    expect(seen.size).toBe(VESSELS.length);
    expect(brims).toBeGreaterThan(0);
    expect(logic.board.get(1)).toBe(0);
  });
});
