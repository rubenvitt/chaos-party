import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BACH_RULES as R, BachLogic, type BachEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new BachLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.hopper(1);
  const other = logic.hopper(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  // Direkt nach dem Start steht jeder erst einen Moment.
  logic.step(0.1);
  return { logic, me, other };
}
function run(logic: BachLogic, seconds: number): BachEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Bach-Hüpfen', () => {
  it('zu jedem Ufer führt ein Weg aus festen Steinen', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { stones } = new BachLogic([1], createMinigameRng(seed), 60_000);
      let cols = new Set(Array.from({ length: R.cols }, (_, col) => col));
      for (let row = 1; row < R.rows; row++) {
        const reach = stones.filter(
          (stone) =>
            stone.row === row &&
            !stone.turtle &&
            [-1, 0, 1].some((side) => cols.has(stone.col + side)),
        );
        cols = new Set(reach.map(({ col }) => col));
      }
      expect(cols.size).toBeGreaterThan(0);
    }
  });

  it('daneben gesprungen: baden und zurück zum letzten festen Halt', () => {
    const { logic, me } = game();
    const wet = Array.from({ length: R.cols }, (_, col) => col).find(
      (col) => !logic.stones.some((stone) => stone.row === 1 && stone.col === col),
    );
    Object.assign(me, { col: wet ?? 0 });
    const home = me.home;
    logic.hop(1);
    expect(run(logic, 0.5)).toContainEqual({ type: 'splash', slot: 1 });
    expect(run(logic, R.swimS)).toContainEqual({ type: 'out', slot: 1 });
    expect([me.col, me.row]).toEqual([home.col, home.row]);
  });

  it('auf einem besetzten Stein ist kein Platz', () => {
    const { logic, me, other } = game();
    const stone = logic.stones.find(({ row, turtle }) => row === 1 && !turtle);
    Object.assign(other, { col: stone?.col, row: 1 });
    Object.assign(me, { col: stone?.col });
    expect(logic.hop(1)?.type).toBe('boing');
    run(logic, 0.5);
    expect(me.row).toBe(0);
  });

  it('eine Schildkröte taucht mit ihrem Reiter ab', () => {
    const { logic, me } = game();
    const turtle = logic.stones.find((stone) => stone.row === 1 && stone.turtle);
    Object.assign(me, { col: turtle?.col });
    logic.hop(1);
    run(logic, 0.5);
    expect(me.row).toBe(1);
    expect(run(logic, R.diveS)).toContainEqual({ type: 'splash', slot: 1 });
  });

  it('ein Druck kurz vor der Landung zählt', () => {
    const { logic, me } = game();
    logic.aim(1, 1, 0);
    me.col = 0;
    logic.hop(1);
    run(logic, R.hopS - 0.1);
    logic.hop(1);
    run(logic, 0.3);
    expect(me.col).toBe(2);
  });
});
