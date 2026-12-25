import { describe, expect, it } from 'vitest';
import {
  bounceBlocks,
  bounceBounds,
  clearWay,
  driveVehicle,
  ramSide,
  turnTowards,
  vehicleSpeed,
  wayAround,
  wrapAngle,
  type Vehicle,
} from './vehicle.ts';

const STEP = 1 / 60;
const make = (over: Partial<Vehicle> = {}): Vehicle => ({
  ...{ x: 0, z: 0, vx: 0, vz: 0, heading: 0 },
  ...over,
});
const RULES = { speed: 6, pull: 2, grip: 6, turn: 3 };

describe('Fahrzeug', () => {
  it('beschleunigt in Fahrtrichtung bis zum Tempo', () => {
    const car = make({ heading: Math.PI / 2 });
    for (let t = 0; t < 4; t += STEP) driveVehicle(car, 1, STEP, RULES);
    expect(car.vx).toBeCloseTo(6, 1);
    expect(car.vz).toBeCloseTo(0, 6);
    expect(car.x).toBeGreaterThan(18);
  });

  it('auf Eis rutscht es quer weiter, mit Halt nicht', () => {
    const slide = (grip: number) => {
      const car = make({ vx: 5 });
      for (let t = 0; t < 0.5; t += STEP) driveVehicle(car, 0, STEP, { ...RULES, grip });
      return vehicleSpeed(car).across;
    };
    expect(slide(6)).toBeLessThan(0.4);
    expect(slide(0.5)).toBeGreaterThan(3.5);
  });

  it('dreht höchstens mit `turn` und auf dem kurzen Weg', () => {
    const car = make({ heading: 3 });
    expect(turnTowards(car, { x: -1, y: -0.2 }, STEP, 3)).toBeCloseTo(3, 6);
    expect(Math.abs(wrapAngle(car.heading - 3))).toBeCloseTo(3 * STEP, 6);
    expect(turnTowards(car, { x: 0, y: 0 }, STEP, 3)).toBe(0);
  });
});

describe('Aufprall', () => {
  it('Bande wirft zurück, eckig und rund', () => {
    const car = make({ x: 5.8, vx: 4 });
    expect(bounceBounds(car, { kind: 'rect', halfX: 6, halfZ: 4 }, 0.5, 0.5)).toBe(4);
    expect(car.x).toBe(5.5);
    expect(car.vx).toBeCloseTo(-2, 9);
    const round = make({ z: -4.9, vz: -3 });
    expect(bounceBounds(round, { kind: 'circle', radius: 5 }, 0.5, 1)).toBeCloseTo(3, 9);
    expect(round.z).toBeCloseTo(-4.5, 9);
    expect(round.vz).toBeCloseTo(3, 9);
    expect(bounceBounds(make(), { kind: 'circle', radius: 5 }, 0.5, 1)).toBe(0);
  });

  it('aus einem Kasten kommt man heraus, auch von innen', () => {
    const blocks = [{ x: 0, z: 0, halfX: 2, halfZ: 0.5 }];
    const car = make({ x: 1, z: 0.8, vz: -4 });
    expect(bounceBlocks(car, blocks, 0.5, 0)).toBeCloseTo(4, 9);
    expect(car.z).toBeCloseTo(1, 9);
    expect(car.vz).toBeCloseTo(0, 9);
    const inside = make({ x: 0, z: 0.1 });
    bounceBlocks(inside, blocks, 0.5, 0);
    expect(inside.z).toBeCloseTo(1, 9);
  });

  it('unterscheidet vorn, Seite und hinten', () => {
    const car = make();
    expect(ramSide(car, { x: 0.2, z: 1 })).toBe('vorn');
    expect(ramSide(car, { x: 1, z: 0 })).toBe('seite');
    expect(ramSide(car, { x: 0.3, z: -1 })).toBe('hinten');
  });
});

describe('Weg um Kästen', () => {
  const blocks = [{ x: 0, z: 0, halfX: 2, halfZ: 0.5 }];

  it('erkennt freie und versperrte Strecken', () => {
    expect(clearWay({ x: -3, z: 2 }, { x: 3, z: 2 }, blocks, 0.5)).toBe(true);
    expect(clearWay({ x: 0, z: 2 }, { x: 0, z: -2 }, blocks, 0.5)).toBe(false);
  });

  it('führt über eine freie Ecke zum Ziel', () => {
    const goal = { x: 1, z: -2 };
    const corner = wayAround({ x: 1, z: 2 }, goal, blocks, 0.5);
    expect(corner.x).toBeGreaterThan(2.5);
    expect(corner.z).toBeGreaterThan(0.5);
    const next = wayAround(corner, goal, blocks, 0.5);
    expect(next.z).toBeLessThan(0);
    expect(wayAround(next, goal, blocks, 0.5)).toBe(goal);
  });
});
