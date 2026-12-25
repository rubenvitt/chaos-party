import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { HANG, WALZE_RULES as R, WalzeLogic, type WalzeEvent } from './logic.ts';

const STEP = 1 / 60;
function make(slots: readonly Slot[] = [1], stumps = false) {
  const logic = new WalzeLogic(slots, createMinigameRng(3), 40_000);
  if (!stumps) (logic.stumps as { x: number; z: number }[]).length = 0;
  return logic;
}
const run = (logic: WalzeLogic, seconds: number) => {
  const events: WalzeEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...logic.step(STEP));
  return events;
};
/** Hält so lange, lässt los und wartet, bis der Ball liegt. */
function roll(logic: WalzeLogic, slot: Slot, hold: number): number {
  logic.hold(slot, true);
  run(logic, hold);
  logic.hold(slot, false);
  run(logic, 2);
  return logic.slope.count(slot);
}

describe('Schneewalze', () => {
  it('kleine Bälle malen schmal und kurz, große breit und bis unten', () => {
    const small = roll(make(), 1, 0.05);
    const large = roll(make(), 1, R.growS);
    expect(small).toBeGreaterThanOrEqual(R.reach[0] - 1);
    expect(small).toBeLessThanOrEqual(2 * (R.reach[0] + 1));
    expect(large).toBeGreaterThan(small * 1.5);
    expect(large % R.rows).toBe(0);
  });

  it('nach dem Loslassen dauert es, bis der nächste Ball wächst', () => {
    const logic = make();
    expect(logic.hold(1, false)).toBeNull();
    logic.hold(1, true);
    run(logic, 0.3);
    expect(logic.hold(1, false)).toMatchObject({ type: 'roll' });
    expect(logic.hold(1, true)).toBeNull();
    run(logic, R.reload[1]);
    expect(logic.hold(1, true)).toEqual({ type: 'grow', slot: 1 });
  });

  it('am Baumstumpf platzt der Ball zu einem Klecks', () => {
    const logic = make([1], true);
    const stump = logic.stumps[0] ?? { x: 0, z: 0 };
    const ball = { id: 77, slot: 1 as const, size: 0.5, radius: 0.9, x: stump.x, z: 5, endZ: -5 };
    logic.balls.push(ball);
    expect(run(logic, 2)).toContainEqual({ type: 'end', ball, burst: true });
    expect(ball.z).toBeGreaterThan(stump.z);
  });

  it('fremde Bahnen ziehen große Bälle zur Seite', () => {
    const logic = make([1, 2]);
    const right = HANG.where(({ x }) => x > 0 && x < 3);
    logic.slope.claimAll(right, 2);
    const ball = { id: 77, slot: 1 as const, size: 1, radius: 1.2, x: -1.2, z: 5, endZ: -5 };
    expect(logic.pull({ ...ball, z: 4 })).toBe(1);
    logic.balls.push(ball);
    run(logic, 1);
    expect(ball.x).toBeGreaterThan(-0.9);
  });
});
