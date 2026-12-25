/**
 * Bestellkarten (CHAOS-109): Tafeln, auf denen nur Bilder stehen, die Waren des Spiels in klein.
 * Was schon da ist, verschwindet und hinterlässt einen grünen Haken: Form und Farbe sagen dasselbe.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { SLOT_COLOR, type PropPart } from './parts.ts';
import type { NodePool } from './pool.ts';
import { buildProp, compactPool, mergedPool } from './props.ts';
import type { MinigameStage } from './stage.ts';

const TICK = { finish: 'lack', emissive: 0.5 } as const;
/** Haken, steht in der x/y-Ebene (Blick −z). */
const TICK_PARTS: readonly PropPart[] = [
  ['box', [0.34, 0.12, 0.08], '#2fb344', [-0.17, -0.07, 0], { ...TICK, rot: [0, 0, -0.8] }],
  ['box', [0.62, 0.12, 0.08], '#2fb344', [0.14, 0.02, 0], { ...TICK, rot: [0, 0, 0.9] }],
];

/** Ware in mehreren Sorten: je Sorte ein Vorrat, je Bild `begin`, `put` für alles, was da ist, `end`. */
export class GoodsPools {
  private constructor(private readonly pools: readonly NodePool<TransformNode>[]) {}

  /** `warm` Stück je Sorte entstehen schon beim Aufbau. */
  static async create(
    stage: MinigameStage,
    role: string,
    kinds: readonly (readonly PropPart[])[],
    warm: number,
  ): Promise<GoodsPools> {
    const pools: NodePool<TransformNode>[] = [];
    for (const parts of kinds) pools.push(await compactPool(stage, role, parts, warm));
    return new GoodsPools(pools);
  }

  begin(): void {
    for (const pool of this.pools) pool.recycle();
  }

  /** `key` ist je Sorte eindeutig. */
  put(kind: number, key: number, at: OrderCardAt, size = 1, turn = 0): TransformNode | undefined {
    const node = this.pools[kind]?.acquire(key);
    node?.position.set(at.x, at.y, at.z);
    node?.rotation.set(0, turn, 0);
    node?.scaling.setAll(size);
    return node;
  }

  end(): void {
    for (const pool of this.pools) pool.sweep();
  }
}

export interface OrderCardOptions {
  /** Bilder je Sorte (dieselben Teile wie die Ware, etwa 1 m groß). */
  readonly pictures: readonly (readonly PropPart[])[];
  /** Je Karte die Farbe des Rahmens (Slot-Farbe). */
  readonly frames: readonly string[];
  /** Höchstens so viele Bilder je Karte. */
  readonly most: number;
  /** Größe eines Bildes (1 = wie die Ware). */
  readonly scale: number;
  /** Platz je Bild auf der Karte (m). */
  readonly gap: number;
  /** Karte liegt flach (Draufsicht) statt aufrecht zu stehen. */
  readonly lying?: boolean;
  /** Mitte des Bildes über seinem Fuß, in Metern der Ware (Standard 0,4). */
  readonly middle?: number;
}

export interface OrderCardAt {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export class OrderCards {
  private constructor(
    private readonly options: OrderCardOptions,
    private readonly cards: readonly TransformNode[],
    private readonly pictures: GoodsPools,
    private readonly ticks: NodePool<TransformNode>,
  ) {}

  static async create(stage: MinigameStage, options: OrderCardOptions): Promise<OrderCards> {
    const { frames, gap, lying, most, pictures } = options;
    const [width, height] = [most * gap + 0.24, gap + 0.24];
    const size = (grow: number, thick: number) =>
      lying ? [width + grow, thick, height + grow] : [width + grow, height + grow, thick];
    const back = (by: number) => (lying ? [0, -by, 0] : [0, 0, by]);
    const card: readonly PropPart[] = [
      ['box', size(0.2, 0.06), SLOT_COLOR, back(0.1), { finish: 'lack' }],
      ['box', size(0, 0.06), '#fffdf5', back(0.05), { finish: 'matt', emissive: 0.3 }],
    ];
    const cards = frames.map((slotColor, n) =>
      buildProp(stage, 'bestellkarte', card, n, { slotColor }),
    );
    const goods = await GoodsPools.create(stage, 'bestellbild', pictures, frames.length);
    const ticks = await mergedPool(stage, 'bestellhaken', TICK_PARTS, frames.length * most);
    return new OrderCards(options, cards, goods, ticks);
  }

  /** Am Anfang jedes Bildes, dann `draw` je Karte, am Ende `end`. */
  begin(): void {
    this.pictures.begin();
    this.ticks.recycle();
  }

  /** `pulse` (0 … 1) hebt das nächste offene Bild hervor, wenn die Reihenfolge zählt. */
  draw(
    card: number,
    at: OrderCardAt,
    wants: readonly number[],
    done: readonly boolean[],
    pulse = 0,
  ): void {
    const { gap, lying, middle = 0.4, most, scale } = this.options;
    const node = this.cards[card];
    node?.setEnabled(true);
    node?.position.set(at.x, at.y, at.z);
    if (node) node.scaling.x = (wants.length * gap + 0.24) / (most * gap + 0.24);
    for (const [n, kind] of wants.entries()) {
      const x = at.x + (n - (wants.length - 1) / 2) * gap;
      const key = card * 10 + n;
      if (done[n]) {
        const tick = this.ticks.acquire(key);
        tick.position.set(x, at.y + (lying ? 0.08 : 0), at.z - (lying ? 0 : 0.08));
        tick.rotation.x = lying ? Math.PI / 2 : 0;
        tick.scaling.setAll(gap);
        continue;
      }
      const size = scale * (n === done.indexOf(false) ? 1 + pulse * 0.3 : 1);
      const spot = lying
        ? { x, y: at.y, z: at.z }
        : { x, y: at.y - middle * size, z: at.z - 0.12 - size * 0.3 };
      this.pictures.put(kind, key, spot, size);
    }
  }

  hide(card: number): void {
    this.cards[card]?.setEnabled(false);
  }

  end(): void {
    this.pictures.end();
    this.ticks.sweep();
  }
}
