import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { SCHAUM_RULES as R, SchaumLogic, type SchaumEvent } from './logic.ts';

const STEP = 1 / 60;

/** Schüsseln mit fester Höhe; die Köchin kommt erst um `visitAt`. */
function game(heights: readonly number[], visitAt = 30) {
  const slots = heights.map((_, index) => (index + 1) as Slot);
  const logic = new SchaumLogic(slots, createMinigameRng(2), 40_000);
  logic.visitAt = visitAt;
  for (const [index, bowl] of logic.bowls.entries()) bowl.height = heights[index] ?? 0;
  return logic;
}
function run(logic: SchaumLogic, seconds: number, speed = 0) {
  const events: SchaumEvent[] = [];
  const until = logic.clock.time + seconds;
  while (logic.clock.time < until - 1e-9) {
    const angle = logic.clock.time * speed * Math.PI * 2;
    if (speed) logic.turn(1, Math.sin(angle), Math.cos(angle));
    events.push(...logic.step(STEP));
  }
  return events;
}
const height = (logic: SchaumLogic, slot: Slot) => logic.bowl(slot)?.height ?? 0;

describe('Schaumschläger', () => {
  it('Kurbeln hebt den Schaum, die Richtung ist egal, ohne sackt er ab', () => {
    const right = game([20]);
    run(right, 2, 1.5);
    const left = game([20]);
    run(left, 2, -1.5);
    expect(height(right, 1)).toBeGreaterThan(40);
    expect(height(left, 1)).toBeCloseTo(height(right, 1), 0);
    const still = game([60]);
    run(still, 2);
    expect(height(still, 1)).toBeLessThan(50);
  });

  it('über den Rand kippt der Schaum in die nächste Schüssel, reihum', () => {
    const logic = game([10, 50, 101]);
    expect(run(logic, STEP)).toContainEqual({ type: 'tip', slot: 3, into: 1 });
    expect(height(logic, 3)).toBeLessThan(1);
    expect(height(logic, 1)).toBeCloseTo(10 + R.spill, 0);
  });

  it('der geschenkte Schaum kann die nächste mitreißen', () => {
    const tips = run(game([101, 90, 20]), STEP).filter(({ type }) => type === 'tip');
    expect(tips.map(({ slot }) => slot)).toEqual([1, 2]);
  });

  it('die Köchin klingelt vorher und belohnt Höhe im Quadrat', () => {
    const logic = game([95, 48], R.noticeS + 0.1);
    const events = run(logic, R.noticeS + 0.05);
    expect(events).toEqual([{ type: 'notice' }]);
    for (const bowl of logic.bowls) bowl.height = bowl.slot === 1 ? 95 : 48;
    const [high, low] = run(logic, 0.1).map(({ points }) => points ?? 0);
    expect(high).toBeGreaterThan(R.highBonus + 15);
    expect(low).toBeLessThan(6);
  });

  it('die letzte Kelle kommt genau zum Schluss und zählt doppelt', () => {
    const logic = game([0]);
    logic.visitAt = 36;
    run(logic, 36.1);
    expect(logic.last).toBe(true);
    const bowl = logic.bowl(1);
    while (!logic.finished) {
      if (bowl) bowl.height = 70;
      const scoop = logic.step(STEP).find(({ type }) => type === 'scoop');
      if (scoop) expect(scoop.points).toBe(2 * Math.floor(0.69 ** 2 * R.fullPoints));
    }
    expect(logic.board.get(1)).toBeGreaterThan(0);
  });
});
