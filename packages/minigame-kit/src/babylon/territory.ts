/**
 * Gebiet im Bild (CHAOS-106): Wem ein Feld gehört, zeigt eine Platte in Slot-Farbe mit
 * ausgestanztem Slot-Symbol (● ▲ ■ ★). So bleibt es auch ohne Farbsehen lesbar: Die Form sagt
 * dasselbe wie die Farbe. Eine Platte ist ein einziges Mesh, ein ganzes Raster kostet also je Feld
 * nur einen Zeichenaufruf.
 */
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { Slot } from '@chaos-party/minigame-sdk';
import { markVisual, type MinigamePlayer } from '@chaos-party/minigame-sdk/babylon';
import type { Point } from '../geometry.ts';
import type { Owner } from '../territory.ts';
import { flatMesh, symbolBlock, symbolOutline } from './badges.ts';
import { NodePool } from './pool.ts';
import type { MinigameStage, StageMaterialOptions } from './stage.ts';

/** Größe des ausgestanzten Symbols als Anteil der halben Plattenbreite. */
const SYMBOL_SHARE = 0.62;

/** Quadratische Platte (Kante `size`) mit Loch in Form des Slot-Symbols, flach am Boden. */
export function stencilMesh(scene: Scene, name: string, symbol: string, size: number): Mesh {
  const half = size / 2;
  const hole = symbolOutline(symbol, half * SYMBOL_SHARE);
  const quarter = Math.PI / 2;
  const angles = [
    ...hole.map(([x, y]) => Math.atan2(y, x)),
    ...[-1.5, -0.5, 0.5, 1.5].map((n) => n * quarter),
  ].sort((a, b) => a - b);
  // Innen und außen auf denselben Strahlen: Zwischen zwei Strahlen liegt immer ein Viereck.
  const rays = angles.filter((angle, index) => angle - (angles[index - 1] ?? -9) > 1e-4);
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [index, angle] of rays.entries()) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const inner = rayLength(hole, cos, sin);
    const outer = half / Math.max(Math.abs(cos), Math.abs(sin));
    positions.push(cos * inner, sin * inner, 0, cos * outer, sin * outer, 0);
    const [a, b] = [index * 2, ((index + 1) % rays.length) * 2];
    indices.push(a, b + 1, b, a, a + 1, b + 1);
  }
  const mesh = flatMesh(scene, name, positions, indices);
  mesh.rotation.x = Math.PI / 2;
  mesh.bakeCurrentTransformIntoVertices();
  return mesh;
}

/** Wie weit der Umriss in Richtung (cos, sin) vom Ursprung reicht. */
function rayLength(outline: readonly [number, number][], cos: number, sin: number): number {
  let length = 0;
  for (const [index, [ax, ay]] of outline.entries()) {
    const [bx, by] = outline[(index + 1) % outline.length] ?? [ax, ay];
    const [ex, ey] = [bx - ax, by - ay];
    const cross = cos * ey - sin * ex;
    if (Math.abs(cross) < 1e-9) continue;
    const along = (ax * ey - ay * ex) / cross;
    const share = (ax * sin - ay * cos) / cross;
    if (along > 0 && share >= -1e-6 && share <= 1 + 1e-6) length = Math.max(length, along);
  }
  return length;
}

export interface TerritoryOptions {
  /** Darstellungs-Rolle der Platten. */
  readonly role: string;
  /** Mitte jedes Felds. */
  readonly cells: readonly Point[];
  readonly players: readonly MinigamePlayer[];
  /** Höhe über dem Boden. */
  readonly y: number;
  /** Kantenlänge (Standard 0,94: ein schmaler Spalt zwischen Feldern von 1 × 1). */
  readonly size?: number;
  /** So viele Platten je Slot vorab bauen (Standard: gleicher Anteil aller Felder, aufgerundet). */
  readonly warm?: number;
  readonly material?: StageMaterialOptions;
}

export class TerritoryView {
  private readonly pools = new Map<Slot, NodePool<Mesh>>();
  private readonly shown: Owner[];

  private constructor(private readonly options: TerritoryOptions) {
    this.shown = options.cells.map(() => 0);
  }

  static async create(stage: MinigameStage, options: TerritoryOptions): Promise<TerritoryView> {
    const view = new TerritoryView(options);
    const { role, players, cells, size = 0.94, material } = options;
    const share = options.warm ?? Math.ceil((cells.length / Math.max(1, players.length)) * 1.4);
    for (const { slot, symbol, color } of players) {
      await stage.pace();
      const base = stencilMesh(stage.scene, stage.name(role, 'form', slot), symbol, size);
      stage.add(base, color, { finish: 'matt', emissive: 0.12, ...material }).setEnabled(false);
      const pool = new NodePool<Mesh>(() => {
        const key = stage.count;
        return stage.track(markVisual(base.clone(stage.name(role, key)), role, key));
      });
      await pool.warm(stage, Math.min(cells.length, share));
      view.pools.set(slot, pool);
    }
    return view;
  }

  /** Nur Geändertes anfassen; liefert die Felder, die den Besitzer gewechselt haben. */
  sync(owners: readonly Owner[]): number[] {
    const changed: number[] = [];
    for (const [index, owner] of owners.entries()) {
      const before = this.shown[index];
      const cell = this.options.cells[index];
      if (before === undefined || before === owner || !cell) continue;
      if (before !== 0) this.pools.get(before)?.release(index);
      this.shown[index] = owner;
      changed.push(index);
      if (owner === 0) continue;
      const plate = this.pools.get(owner)?.acquire(index);
      plate?.position.set(cell.x, this.options.y, cell.z);
      plate?.scaling.setAll(1);
    }
    return changed;
  }

  /** Platte eines Felds (anheben, wachsen lassen); `undefined`, wenn es frei ist. */
  plate(index: number): Mesh | undefined {
    const owner = this.shown[index];
    return owner ? this.pools.get(owner)?.get(index) : undefined;
  }
}

export interface SymbolBlockOptions extends StageMaterialOptions {
  readonly radius: number;
  readonly depth: number;
  /** Liegt flach auf dem Boden (Symbol nach oben) statt zu stehen. */
  readonly lying?: boolean;
}

/** Vorrat von Klötzen in Form und Farbe eines Slots (`symbolBlock`), je Stück ein Mesh. */
export async function symbolPool(
  stage: MinigameStage,
  role: string,
  { slot, symbol, color }: MinigamePlayer,
  { radius, depth, lying, ...material }: SymbolBlockOptions,
  warm: number,
): Promise<NodePool<TransformNode>> {
  const base = symbolBlock(stage.scene, stage.name(role, 'form', slot), symbol, radius, depth);
  if (lying) {
    base.computeWorldMatrix(true);
    const { center } = base.getBoundingInfo().boundingBox;
    base.position.set(0, depth / 2, symbol === '▲' ? -center.y * 0.8 : -center.y);
    base.rotation.x = Math.PI / 2;
    base.bakeCurrentTransformIntoVertices();
  }
  stage.add(base, color, { finish: 'lack', ...material }).setEnabled(false);
  const pool = new NodePool<TransformNode>(() => {
    const key = stage.count;
    return stage.track(markVisual(base.clone(stage.name(role, key)), role, key));
  });
  await pool.warm(stage, warm);
  return pool;
}

/**
 * Ein Vorrat je Slot für Dinge, die jemandem gehören (Steine, Blumen, Pfosten). Bild neu aufbauen:
 * `recycle`, dann `acquire` für alles, was da ist, dann `sweep` (wie bei `NodePool`).
 */
export class SlotPools {
  private readonly pools = new Map<Slot, NodePool<TransformNode>>();

  static async create(
    players: readonly MinigamePlayer[],
    build: (player: MinigamePlayer) => Promise<NodePool<TransformNode>>,
  ): Promise<SlotPools> {
    const pools = new SlotPools();
    for (const player of players) pools.pools.set(player.slot, await build(player));
    return pools;
  }

  acquire(slot: Slot, key: number): TransformNode | undefined {
    return this.pools.get(slot)?.acquire(key);
  }

  recycle(): void {
    for (const pool of this.pools.values()) pool.recycle();
  }

  sweep(): void {
    for (const pool of this.pools.values()) pool.sweep();
  }
}
