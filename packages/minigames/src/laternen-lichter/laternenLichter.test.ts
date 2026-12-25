import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { distance } from '@chaos-party/minigame-kit';
import { describe, expect, it } from 'vitest';
import { LATERNEN_RULES as R, LaternenLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (slots: readonly Slot[] = [1, 2], seed = 3) =>
  new LaternenLogic(slots, createMinigameRng(seed), 45_000);
const run = (logic: LaternenLogic, seconds: number) => {
  const types: string[] = [];
  for (let t = 0; t < seconds; t += STEP) types.push(...logic.step(STEP).map(({ type }) => type));
  return types;
};
/** Stellt die Figur neben eine Laterne und drückt A. */
function touch(logic: LaternenLogic, slot: Slot, lantern: number) {
  const spot = logic.spots[lantern] ?? { x: 0, z: 0 };
  Object.assign(logic.lighter(slot) ?? {}, { x: spot.x + 0.9, z: spot.z, busyUntil: 0 });
  return logic.handle(slot);
}

describe('Laternen-Lichter', () => {
  it('A zündet an, pustet fremde aus und stellt eigene nach', () => {
    const logic = make();
    expect(touch(logic, 1, 0)).toEqual({ type: 'light', slot: 1, lantern: 0 });
    expect(touch(logic, 1, 0)).toEqual({ type: 'trim', slot: 1, lantern: 0 });
    expect(touch(logic, 2, 0)).toEqual({ type: 'blow', slot: 2, lantern: 0 });
    expect(logic.lights.at(0)).toBe(0);
    // Auspusten braucht Puste: Gleich noch einmal geht nicht.
    expect(logic.handle(2)).toBeNull();
  });

  it('jede brennende Laterne bringt laufend Punkte, bis die Motten kommen', () => {
    const logic = make();
    touch(logic, 1, 0);
    touch(logic, 1, 1);
    run(logic, 3.05);
    expect(logic.board.entries()[0]?.score).toBe(6);
    expect(run(logic, R.mothS)).toContain('moths');
    expect(logic.lights.count(1)).toBe(0);
  });

  it('nachgestellte Laternen brennen länger', () => {
    const logic = make([1]);
    touch(logic, 1, 0);
    run(logic, R.flickerS + 1);
    touch(logic, 1, 0);
    expect(run(logic, R.flickerS)).not.toContain('moths');
    expect(logic.age(0)).toBeGreaterThan(R.flickerS - 0.1);
  });

  it('die Laternen stehen auf Abstand und für alle gleich fair', () => {
    for (let seed = 1; seed < 20; seed++) {
      const { spots } = make([1, 2, 3, 4], seed);
      expect(spots.length).toBeGreaterThanOrEqual(R.lanterns - 2);
      for (const [index, a] of spots.entries()) {
        expect(spots.some((b) => distance(b, { x: -a.x, z: -a.z }) < 1e-6)).toBe(true);
        for (const b of spots.slice(index + 1)) {
          expect(distance(a, b)).toBeGreaterThanOrEqual(R.spread - 1e-6);
        }
      }
    }
  });
});
