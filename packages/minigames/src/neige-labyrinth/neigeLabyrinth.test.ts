import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { cellAt, cellOf, NEIGE_RULES as R, NeigeLogic, type NeigeEvent } from './logic.ts';

const STEP = 1 / 60;

function game(seed = 4) {
  const logic = new NeigeLogic([1, 2], createMinigameRng(seed), 50_000);
  const board = logic.tiltBoard(1);
  const ball = board?.marbles[0];
  if (!board || !ball) throw new Error('Brett fehlt');
  return { logic, board, ball };
}
function run(logic: NeigeLogic, seconds: number): NeigeEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Neige-Labyrinth', () => {
  it('jedes Feld ist erreichbar', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { logic } = game(seed);
      const seen = new Set([0]);
      for (const cell of seen) for (const next of logic.open[cell] ?? []) seen.add(next);
      expect(seen.size).toBe(R.cells * R.cells);
    }
  });

  it('die Kugel rollt der Neigung nach und bleibt immer im Brett', () => {
    const { logic, ball } = game();
    logic.setStick(1, 1, 1);
    run(logic, 5);
    const half = R.cells / 2;
    expect(ball.x + ball.z).toBeGreaterThan(0.2);
    expect(Math.max(Math.abs(ball.x), Math.abs(ball.z))).toBeLessThan(half);
    expect(cellOf(cellAt(7))).toBe(7);
  });

  it('ein Ziel ist anfangs am meisten wert, danach kommt das nächste', () => {
    const { logic, board, ball } = game();
    const first = logic.goalCell(board);
    Object.assign(ball, cellAt(first));
    expect(run(logic, STEP)).toMatchObject([{ type: 'goal', slot: 1, value: R.goalMax }]);
    expect(logic.goalCell(board)).not.toBe(first);
    run(logic, 4 * R.goalDropS + 0.1);
    expect(logic.goalValue(board)).toBe(R.goalMax - 4);
  });

  it('Löcher kündigen sich an, dann fällt die Kugel und startet in der Mitte neu', () => {
    const { logic, ball } = game();
    const [hole] = logic.holes;
    if (!hole) throw new Error('Loch fehlt');
    Object.assign(ball, { x: hole.x, z: hole.z });
    const early = run(logic, R.holeFromS - 0.1);
    expect(early).toContainEqual({ type: 'hole' });
    expect(early.some(({ type }) => type === 'fall')).toBe(false);
    run(logic, 0.15);
    Object.assign(ball, { x: hole.x, z: hole.z, vx: 0, vz: 0, backAt: 0 });
    expect(run(logic, STEP)).toMatchObject([{ type: 'fall', slot: 1 }]);
    run(logic, R.backS + 0.05);
    expect(ball.backAt).toBe(0);
    expect(Math.hypot(ball.x, ball.z)).toBeLessThan(0.3);
  });

  it('später rollen zwei Kugeln auf jedem Brett', () => {
    const { logic } = game();
    expect(run(logic, R.secondS + 0.1)).toContainEqual({ type: 'second' });
    expect(logic.boards.map(({ marbles }) => marbles.length)).toEqual([2, 2]);
  });
});
