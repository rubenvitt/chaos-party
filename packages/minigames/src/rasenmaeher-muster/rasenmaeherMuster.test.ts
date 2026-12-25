import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { DIRS, LAWN, MOW_RULES, MowLogic, laneValue } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1], seed = 3) =>
  new MowLogic(slots, createMinigameRng(seed), 40_000);

/** Läuft, bis der Mäher `count` Felder gemäht hat, und liefert ihre Punkte. */
function mow(logic: MowLogic, count: number): number[] {
  const points: number[] = [];
  for (let step = 0; step < 600 && points.length < count; step++) {
    for (const event of logic.step(STEP)) if (event.type === 'mow') points.push(event.points);
  }
  return points;
}

describe('Rasenmäher-Muster', () => {
  it('zählt auf langen Geraden mehr und fängt nach einer Kurve neu an', () => {
    const logic = make();
    (logic.stones as number[]).length = 0;
    expect(mow(logic, 8)).toEqual([1, 1, 1, 2, 2, 2, 2, 3]);
    expect(laneValue(MOW_RULES.steps[1])).toBe(3);
    logic.steer(1, 0, 1);
    // Ein Feld kann noch zur alten Bahn gehören, dann beginnt die neue bei eins.
    expect(mow(logic, 2).at(-1)).toBe(1);
  });

  it('gemähtes Gras bringt nichts und wächst nach', () => {
    const logic = make();
    mow(logic, 1);
    const cell = logic.lawn.owners.findIndex((owner) => owner === 1);
    expect(logic.tall(cell)).toBe(false);
    logic.steer(1, 1, 0);
    for (let t = 0; t < MOW_RULES.regrowS + 0.5; t += STEP) logic.step(STEP);
    expect(logic.tall(cell)).toBe(true);
  });

  it('Steine lassen den Mäher stottern', () => {
    const logic = make();
    const mower = logic.mower(1);
    const stone = logic.stones[0] ?? 0;
    if (!mower) throw new Error('kein Mäher');
    const { x, z } = DIRS[0];
    mower.cell = LAWN.step(stone, -x, -z) ?? 0;
    const events = logic.step(STEP);
    expect(events).toContainEqual({ type: 'crash', slot: 1, cell: stone });
    expect(mower.stallUntil).toBeGreaterThan(logic.clock.time);
    expect(mower.next).toBeNull();
  });

  it('um jeden Stein und jeden Hügel führt ein Weg herum', () => {
    for (let seed = 1; seed < 12; seed++) {
      const logic = make([1, 2, 3, 4], seed);
      expect(logic.stones).toHaveLength(MOW_RULES.stones);
      for (let step = 0; step < 60 * 30; step++) logic.step(STEP);
      const solid = [...logic.stones, ...logic.moles.map(({ cell }) => cell)];
      for (const cell of solid) {
        expect(LAWN.neighbors(cell).some((next) => solid.includes(next))).toBe(false);
      }
    }
  });
});
