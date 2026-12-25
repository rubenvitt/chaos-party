import { describe, expect, it } from 'vitest';
import {
  blockRod,
  createRod,
  fixLength,
  moveEnd,
  partRods,
  rodAngle,
  rodPoint,
  type Rod,
} from './rod.ts';

const lengthOf = ({ a, b }: Rod) => Math.hypot(b.x - a.x, b.z - a.z);

describe('Stange mit zwei Enden', () => {
  it('ziehen beide auseinander, bleibt sie stehen; gemeinsam kommt sie voran', () => {
    const rod = createRod({ x: 0, z: 0 }, Math.PI / 2, 2);
    moveEnd(rod.a, { x: -1, y: 0 }, 0.5);
    moveEnd(rod.b, { x: 1, y: 0 }, 0.5);
    fixLength(rod, 0.5);
    expect(rodPoint(rod, 0.5).x).toBeCloseTo(0);
    expect(lengthOf(rod)).toBeCloseTo(2);
    for (const end of [rod.a, rod.b]) moveEnd(end, { x: 1, y: 0 }, 0.5);
    fixLength(rod, 0.5);
    expect(rodPoint(rod, 0.5).x).toBeCloseTo(0.5);
  });

  it('allein schleift das andere Ende hinterher', () => {
    const rod = createRod({ x: 0, z: 0 }, Math.PI / 2, 2);
    for (let n = 0; n < 120; n++) {
      moveEnd(rod.a, { x: 0, y: 1 }, 0.05);
      fixLength(rod, 0);
    }
    expect(rod.a.x).toBeCloseTo(-1);
    expect(Math.abs(rodAngle(rod))).toBeGreaterThan(Math.PI - 0.2);
  });

  it('stößt an Kästen und andere Stangen an', () => {
    const box = { x: 0, z: 0, halfX: 0.5, halfZ: 0.5 };
    const rod = createRod({ x: 0, z: 0.6 }, Math.PI / 2, 2);
    expect(blockRod(rod, [box], 0.3, 9, 9)).toBe(true);
    expect(rodPoint(rod, 0.5).z).toBeGreaterThan(0.75);
    const other = createRod({ x: 0, z: 0.9 }, Math.PI / 2, 2);
    expect(partRods(rod, other, 0.6)).toBe(true);
    expect(rodPoint(other, 0.5).z).toBeGreaterThan(rodPoint(rod, 0.5).z);
  });
});
