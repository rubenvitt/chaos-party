import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { visualOf } from '@chaos-party/minigame-sdk/babylon';
import {
  EMPTY_RESIDUE,
  createHeadlessScene,
  createRecordingFx,
  createTestCharacters,
  sceneResidue,
  testPlayers,
} from '@chaos-party/minigame-sdk/testing';
import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import type { Owner } from '../territory.ts';
import { MinigameStage } from './stage.ts';
import { SlotPools, TerritoryView, stencilMesh, symbolPool } from './territory.ts';

/** Fläche eines flachen Meshes am Boden. */
function area(positions: ArrayLike<number>, indices: ArrayLike<number>): number {
  let sum = 0;
  for (let n = 0; n < indices.length; n += 3) {
    const [a = 0, b = 0, c = 0] = [indices[n], indices[n + 1], indices[n + 2]];
    const at = (index: number) => [positions[index * 3] ?? 0, positions[index * 3 + 2] ?? 0];
    const [ax = 0, az = 0] = at(a);
    const [bx = 0, bz = 0] = at(b);
    const [cx = 0, cz = 0] = at(c);
    sum += Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) / 2;
  }
  return sum;
}

/** Zeigen alle Dreiecke dorthin, wohin ihre Normale zeigt? Sonst blendet Babylon sie aus. */
function facesOutward(mesh: Mesh): boolean {
  const positions = mesh.getVerticesData('position') ?? [];
  const normals = mesh.getVerticesData('normal') ?? [];
  const indices = mesh.getIndices() ?? [];
  const wound: number[] = [];
  VertexData.ComputeNormals(positions, indices, wound);
  return wound.every((value, index) => Math.abs(value - (normals[index] ?? 0)) < 1e-3);
}

/** Farbfehlsichtigkeiten nach Machado u. a. (2009), volle Ausprägung, auf lineares RGB. */
const VISION = {
  Protanopie: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  Deuteranopie: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  Tritanopie: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
} as const;

type Triple = readonly [number, number, number];

function linear(hex: string): Triple {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return [r, g, b];
}

/** CIELAB (D65) zu linearem RGB. */
function lab([r, g, b]: Triple): Triple {
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function setUp() {
  const headless = createHeadlessScene();
  const players = testPlayers(4);
  const stage = new MinigameStage(
    {
      scene: headless.scene,
      players,
      seed: 1,
      rng: createMinigameRng(1),
      timeLimitMs: 1000,
      fx: createRecordingFx(),
      characters: createTestCharacters(),
      testMode: true,
      pace: () => Promise.resolve(),
    },
    'gebiet',
  );
  return { headless, players, stage };
}

describe('TerritoryView (CHAOS-106)', () => {
  it('stanzt je Slot eine andere Form aus derselben Platte', () => {
    const { headless, players, stage } = setUp();
    const holes = players.map(({ symbol }) => {
      const mesh = stage.track(stencilMesh(stage.scene, `platte-${symbol}`, symbol, 1));
      const positions = mesh.getVerticesData('position') ?? [];
      const flat = positions.filter((_, index) => index % 3 === 1);
      expect(Math.max(...flat.map(Math.abs))).toBeLessThan(1e-6);
      expect((mesh.getVerticesData('normal') ?? [])[1]).toBeCloseTo(1);
      expect(facesOutward(mesh)).toBe(true);
      return 1 - area(positions, mesh.getIndices() ?? []);
    });
    // Jedes Loch ist deutlich zu sehen, keins frisst die Farbe auf, alle sind verschieden groß.
    for (const hole of holes) {
      expect(hole).toBeGreaterThan(0.1);
      expect(hole).toBeLessThan(0.45);
    }
    expect(new Set(holes.map((hole) => hole.toFixed(2))).size).toBe(4);
    stage.dispose();
    headless.dispose();
  });

  it('zeigt Besitzer, fasst nur Änderungen an und räumt auf', async () => {
    const { headless, players, stage } = setUp();
    const cells = [0, 1, 2].map((x) => ({ x, z: 0 }));
    const view = await TerritoryView.create(stage, { role: 'platte', cells, players, y: 0.1 });
    const owners: Owner[] = [1, 0, 4];
    expect(view.sync(owners)).toEqual([0, 2]);
    expect(view.sync(owners)).toEqual([]);
    const plate = view.plate(0);
    expect(plate?.position.asArray()).toEqual([0, 0.1, 0]);
    expect(plate && visualOf(plate)?.role).toBe('platte');
    expect(view.plate(1)).toBeUndefined();
    owners[0] = 2;
    expect(view.sync(owners)).toEqual([0]);
    expect(plate?.isEnabled()).toBe(false);
    expect(view.plate(0)?.isEnabled()).toBe(true);
    stage.dispose();
    expect(sceneResidue(headless.scene)).toEqual(EMPTY_RESIDUE);
    headless.dispose();
  });

  it('baut Klötze in Form des Slots, stehend und liegend', async () => {
    const { headless, players, stage } = setUp();
    const size = { radius: 0.3, depth: 0.2 };
    const make = (lying: boolean) =>
      SlotPools.create(players, (player) => {
        return symbolPool(stage, 'klotz', player, { ...size, lying }, 1);
      });
    const [standing, flat] = [await make(false), await make(true)];
    for (const { slot } of players) {
      for (const [pools, axis] of [
        [standing, 'z'],
        [flat, 'y'],
      ] as const) {
        const block = pools.acquire(slot, 7);
        block?.computeWorldMatrix(true);
        const box = block?.getHierarchyBoundingVectors();
        expect(box?.min.y).toBeCloseTo(0);
        expect((box?.max[axis] ?? 0) - (box?.min[axis] ?? 0)).toBeCloseTo(size.depth);
        expect(block?.isEnabled()).toBe(true);
        expect(facesOutward(block as Mesh)).toBe(true);
        pools.recycle();
        pools.sweep();
        expect(block?.isEnabled()).toBe(false);
      }
    }
    stage.dispose();
    expect(sceneResidue(headless.scene)).toEqual(EMPTY_RESIDUE);
    headless.dispose();
  });

  it('die Slot-Farben bleiben auch bei Farbfehlsichtigkeit auseinander', () => {
    const colors = testPlayers(4).map(({ color }) => linear(color));
    for (const [name, matrix] of Object.entries(VISION)) {
      const seen = colors.map((color) => {
        const [r = 0, g = 0, b = 0] = matrix.map((row) =>
          Math.min(
            1,
            Math.max(
              0,
              row.reduce((sum, factor, n) => sum + factor * (color[n] ?? 0), 0),
            ),
          ),
        );
        return lab([r, g, b]);
      });
      for (const [index, a] of seen.entries()) {
        for (const b of seen.slice(index + 1)) {
          const gap = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          expect(gap, name).toBeGreaterThan(12);
        }
      }
    }
  });
});
