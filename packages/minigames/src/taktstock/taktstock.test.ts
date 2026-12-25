import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BATON_RULES as R, BatonLogic, DIRECTIONS } from './logic.ts';

const STEP = 1 / 60;
const make = () => new BatonLogic([1, 2, 3, 4], createMinigameRng(3), 45_000, 1);
const point = (logic: BatonLogic, slot: 1 | 2 | 3 | 4, dir: 0 | 1 | 2 | 3) =>
  logic.setStick(slot, DIRECTIONS[dir].x, DIRECTIONS[dir].y);
/** Bis kurz nach dem nächsten bewerteten Schlag. */
function beat(logic: BatonLogic) {
  const events = [];
  const until = logic.nextBeatAt + R.graceS + 0.03;
  while (logic.clock.time < until) events.push(...logic.step(STEP));
  return events;
}

describe('Taktstock-Kanon', () => {
  it('gespielt wird, was einen Schlag vorher gezeigt wurde', () => {
    const logic = make();
    point(logic, 1, 0);
    beat(logic);
    expect(logic.sides).toEqual([0, 0]);
    point(logic, 1, 1);
    point(logic, 2, 0);
    point(logic, 3, 1);
    beat(logic);
    expect(logic.board.get(2)).toBe(R.right);
    expect(logic.board.get(3)).toBe(0);
    // Slot 3 und 4 lagen falsch.
    expect(logic.board.get(1)).toBe(2 * R.wrong[2]);
  });

  it('zeigt der Dirigent nichts, bekommen alle einen Punkt geschenkt', () => {
    const logic = make();
    beat(logic);
    expect(beat(logic).filter(({ type }) => type === 'gift')).toHaveLength(3);
    expect(logic.sides).toEqual([0, 3 * R.gift]);
  });

  it('später liegen zwei Schläge dazwischen', () => {
    const logic = make();
    logic.clock.time = 45 * R.canonAt;
    logic.nextBeatAt = logic.clock.time;
    for (let n = 0; n < 3; n++) beat(logic);
    expect(logic.lag).toBe(2);
    for (const dir of [0, 1, 2] as const) {
      point(logic, 1, dir);
      if (dir === 2) point(logic, 2, 0);
      const had = logic.board.get(2);
      beat(logic);
      if (dir === 2) expect(logic.board.get(2)).toBe(had + R.right);
    }
  });
});
