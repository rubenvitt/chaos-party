import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { ROSEN_RULES as R, RosenLogic, type RosenEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new RosenLogic([1, 2], createMinigameRng(3), 60_000);
  // Reihe 0 liegt fest: 0 1 0 2 1 2, der Rest hat andere Arten.
  const rest = Array.from({ length: 18 }, (_, n) => 3 + (n >> 1));
  const kinds = [0, 1, 0, 2, 1, 2, ...rest];
  for (const [index, rose] of logic.roses.entries()) rose.kind = kinds[index] ?? 0;
  return logic;
}

function wait(logic: RosenLogic, seconds: number): RosenEvent[] {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Setzt einen Platz auf ein Blatt und wartet, bis die Rose aufgeht. */
function visit(logic: RosenLogic, slot: Slot, col: number, row = 0) {
  const who = logic.frogger(slot);
  if (!who) throw new Error('fehlt');
  Object.assign(who, { col, row, landAt: logic.clock.time, opened: false });
  return wait(logic, R.openS + 0.05);
}

const types = (events: readonly RosenEvent[]) => events.map(({ type }) => type);

describe('Seerosen-Paare', () => {
  it('je zwei Rosen sind gleich', () => {
    const { roses } = new RosenLogic([1], createMinigameRng(9), 60_000);
    const counts = new Map<number, number>();
    for (const { kind } of roses) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    expect([...counts.values()]).toEqual(Array.from({ length: R.kinds }, () => 2));
  });

  it('zwei gleiche nacheinander sind ein Paar', () => {
    const logic = game();
    visit(logic, 1, 0);
    expect(types(visit(logic, 1, 2))).toContain('pair');
    expect(logic.board.get(1)).toBe(1);
  });

  it('zwei verschiedene gehen wieder zu', () => {
    const logic = game();
    visit(logic, 1, 0);
    visit(logic, 1, 1);
    expect(logic.roses.filter((rose) => logic.isOpen(rose))).toHaveLength(
      logic.frogger(2)?.opened ? 3 : 2,
    );
    wait(logic, R.closeS + 0.1);
    expect(logic.roses.some((rose) => rose.openFor === 1)).toBe(false);
    expect(logic.board.get(1)).toBe(0);
  });

  it('eine fremde offene Rose darf man wegschnappen', () => {
    const logic = game();
    visit(logic, 1, 0);
    const pair = visit(logic, 2, 2).find(({ type }) => type === 'pair');
    expect(pair).toMatchObject({ from: 1 });
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([0, 1]);
    expect(logic.frogger(1)?.first).toBeNull();
  });

  it('wer weiterhüpft, deckt nichts auf, und besetzte Blätter bleiben besetzt', () => {
    const logic = game();
    Object.assign(logic.frogger(2) ?? {}, { col: 2, row: 0, opened: true });
    logic.setStick(1, 1, 0);
    const events = wait(logic, 1);
    expect(types(events)).toContain('bonk');
    expect(types(events)).not.toContain('open');
    expect(logic.frogger(1)?.col).toBe(1);
  });

  it('der Frosch vertauscht zwei Rosen, nach einem Paar wächst alles wieder doppelt', () => {
    const logic = game();
    const frog = wait(logic, 5.2).find((event) => event.type === 'frog');
    if (frog?.type !== 'frog') throw new Error('kein Frosch');
    const { a, b } = frog.swap;
    const before = [a.col, a.row, b.col, b.row];
    wait(logic, R.swapS);
    expect([b.col, b.row, a.col, a.row]).toEqual(before);
    expect(new Set(logic.roses.map(({ col, row }) => row * 10 + col)).size).toBe(24);
  });

  it('wer zuerst genug Paare hat, gewinnt', () => {
    const logic = game();
    logic.board.set(1, R.goal - 1);
    visit(logic, 1, 0);
    visit(logic, 1, 2);
    expect(logic.winner).toBe(1);
    expect(logic.finished).toBe(true);
  });
});
