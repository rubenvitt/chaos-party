import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PLANK_RULES as R, PlankLogic, type Plank } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new PlankLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: PlankLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Personen an beide Enden eines Bretts stellen und zupacken lassen. */
function lift(logic: PlankLogic, a: 1 | 2 | 3 | 4, b?: 1 | 2 | 3 | 4): Plank {
  const plank = logic.planks[0];
  if (!plank) throw new Error('kein Brett');
  Object.assign(logic.porter(a) ?? {}, plank.rod.a);
  logic.press(a);
  if (b !== undefined) {
    Object.assign(logic.porter(b) ?? {}, plank.rod.b);
    logic.press(b);
  }
  return plank;
}
const middleX = ({ rod }: Plank) => (rod.a.x + rod.b.x) / 2;

describe('Bretter-Brücke', () => {
  it('zusammen getragen kommt ein Brett viel weiter als geschleift', () => {
    const way = (pair: boolean) => {
      const logic = make();
      const plank = lift(logic, 1, pair ? 4 : undefined);
      for (const slot of [1, 4] as const) logic.setStick(slot, 0, 0.7);
      for (const slot of [1, 4] as const) logic.setStick(slot, -1, 0);
      const from = middleX(plank);
      run(logic, 0.7);
      return from - middleX(plank);
    };
    expect(way(true)).toBeGreaterThan(2 * way(false));
  });

  it('laufen beide auseinander, bewegt sich das Brett nicht', () => {
    const logic = make();
    const plank = lift(logic, 1, 4);
    const from = middleX(plank);
    logic.setStick(1, -1, 0);
    logic.setStick(4, 1, 0);
    run(logic, 0.5);
    expect(middleX(plank)).toBeCloseTo(from, 1);
  });

  it('am Steg wird es ein Stück Brücke, und loslassen lässt es liegen', () => {
    const logic = make();
    const plank = lift(logic, 1, 4);
    expect(logic.release(4)?.type).toBe('drop');
    expect(plank.hands.b === null || plank.hands.a === null).toBe(true);
    const { length, points } = R.kinds[plank.kind];
    Object.assign(plank.rod.a, { x: -5, z: -length / 2 });
    Object.assign(plank.rod.b, { x: -5, z: length / 2 });
    expect(logic.step(STEP).map(({ type }) => type)).toContain('lay');
    expect(logic.sides).toEqual([points, 0]);
    expect(logic.bridges[0]).toEqual([plank.kind]);
  });

  it('eine fertige Brücke bringt Extrapunkte und fängt neu an', () => {
    const logic = make();
    logic.bridges[1].push(1, 1);
    const plank = lift(logic, 2, 3);
    Object.assign(plank.rod.a, { x: 5, z: -0.8 });
    Object.assign(plank.rod.b, { x: 5, z: 0.8 });
    expect(logic.step(STEP).map(({ type }) => type)).toContain('bridge');
    expect(logic.sides[1]).toBe(R.kinds[plank.kind].points + R.done);
    expect(logic.bridges[1]).toEqual([]);
  });
});
