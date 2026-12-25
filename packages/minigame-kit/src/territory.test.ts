import { describe, expect, it } from 'vitest';
import { distanceToSegment, insidePolygon, segmentsCross } from './geometry.ts';
import { Raster } from './raster.ts';
import { Territory } from './territory.ts';

describe('Territory (CHAOS-106)', () => {
  it('vergibt Felder und nennt den Vorbesitzer', () => {
    const area = new Territory(4);
    expect(area.claim(1, 2)).toBe(0);
    expect(area.claim(1, 3)).toBe(2);
    expect(area.claimAll([0, 1, 2], 3)).toBe(2);
    expect([area.count(3), area.count(2), area.count(0)]).toEqual([3, 0, 1]);
    expect(area.claim(9, 1)).toBe(0);
    expect(area.owners).toHaveLength(4);
  });

  it('findet das größte zusammenhängende Gebiet, nicht über Ecken und nicht um den Rand', () => {
    const raster = new Raster(4, 3);
    const area = new Territory(raster.size);
    // Zeile 0: Feld 3 am Rand; Zeile 1: Feld 4 am anderen Rand (Nummern folgen aufeinander).
    area.claimAll([3, 4, 5, 9, 2], 1);
    expect(area.largestPatch(1, raster.neighbors).sort((a, b) => a - b)).toEqual([4, 5, 9]);
    expect(area.largestPatch(2, raster.neighbors)).toEqual([]);
  });
});

describe('Raster und Geometrie für Gebiete', () => {
  it('Nachbarn und Schritte bleiben im Raster', () => {
    const raster = new Raster(4, 3);
    expect(raster.neighbors(0).sort((a, b) => a - b)).toEqual([1, 4]);
    expect(raster.neighbors(5)).toHaveLength(4);
    expect(raster.step(3, 1, 0)).toBeNull();
    expect(raster.step(3, 0, 1)).toBe(7);
  });

  it('insidePolygon kennt auch eingedrückte Formen, die Umlaufrichtung ist egal', () => {
    const shape = [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 4, z: 4 },
      { x: 2, z: 1 },
      { x: 0, z: 4 },
    ];
    expect(insidePolygon({ x: 0.5, z: 2 }, shape)).toBe(true);
    expect(insidePolygon({ x: 2, z: 2 }, shape)).toBe(false);
    expect(insidePolygon({ x: 0.5, z: 2 }, [...shape].reverse())).toBe(true);
    expect(insidePolygon({ x: 1, z: 1 }, shape.slice(0, 2))).toBe(false);
  });

  it('segmentsCross und distanceToSegment', () => {
    const [a, b] = [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
    ];
    expect(segmentsCross(a, b, { x: 2, z: -1 }, { x: 2, z: 1 })).toBe(true);
    expect(segmentsCross(a, b, { x: 2, z: 1 }, { x: 2, z: 3 })).toBe(false);
    expect(segmentsCross(a, b, b, { x: 2, z: 3 })).toBe(false);
    expect(distanceToSegment({ x: 2, z: 3 }, a, b)).toBe(3);
    expect(distanceToSegment({ x: 7, z: 4 }, a, b)).toBe(5);
    expect(distanceToSegment({ x: 3, z: 4 }, a, a)).toBe(5);
  });
});
