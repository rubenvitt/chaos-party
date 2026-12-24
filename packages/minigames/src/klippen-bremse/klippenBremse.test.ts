import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { BREMS_RULES as R, BremsLogic } from './logic.ts';

const STEP = 1 / 60;
const make = () => new BremsLogic([1, 2, 3], createMinigameRng(3), 42_000);
function toRun(logic: BremsLogic, run: number): void {
  while (logic.run < run || logic.phase !== 'fahrt') logic.step(STEP);
}
/** Bremst, sobald der Wagen bei `margin` vor der Kante stehen bliebe. */
function drive(logic: BremsLogic, margins: readonly (number | null)[]): void {
  while (logic.phase === 'fahrt') {
    for (const [n, car] of logic.cars.entries()) {
      const margin = margins[n];
      if (margin === null || margin === undefined) continue;
      if (logic.stopsAt(car.at, car.speed) >= -margin) logic.setBrake(car.slot, true);
    }
    logic.step(STEP);
  }
}

describe('Klippen-Bremse', () => {
  it('näher an der Kante zählt mehr, wer fällt, geht leer aus', () => {
    const logic = make();
    toRun(logic, 0);
    drive(logic, [0.3, 2, null]);
    const [near, far, fallen] = logic.cars;
    expect(near?.points).toBeGreaterThan(far?.points ?? 99);
    expect(far?.points).toBeGreaterThan(0);
    expect(fallen?.state).toBe('fällt');
    expect(fallen?.points).toBe(0);
  });

  it('wer steht, der steht: Loslassen bringt ihn nicht wieder ins Rollen', () => {
    const logic = make();
    toRun(logic, 0);
    logic.setBrake(1, true);
    while (logic.car(1)?.state === 'rollt') logic.step(STEP);
    const at = logic.car(1)?.at;
    logic.setBrake(1, false);
    for (let n = 0; n < 30; n++) logic.step(STEP);
    expect(logic.car(1)?.at).toBe(at);
  });

  it('Butter verlängert den Bremsweg, Krümel verkürzen ihn', () => {
    const logic = make();
    const at = -4;
    const plain = logic.stopsAt(at, 6);
    logic.patches = [{ kind: 'butter', from: -4, to: -2.5 }];
    expect(logic.stopsAt(at, 6)).toBeGreaterThan(plain);
    logic.patches = [{ kind: 'crumbs', from: -4, to: -2.5 }];
    expect(logic.stopsAt(at, 6)).toBeLessThan(plain);
  });

  it('alle starten gleich, und fünf Läufe füllen genau die Spielzeit', () => {
    const logic = make();
    for (let run = 0; run < R.runs; run++) {
      toRun(logic, run);
      expect(new Set(logic.cars.map(({ at, speed }) => `${at}/${speed}`)).size).toBe(1);
    }
    while (!logic.finished) logic.step(STEP);
    expect(R.runs * R.runS).toBeCloseTo(42);
    expect(logic.run).toBe(R.runs - 1);
  });
});
