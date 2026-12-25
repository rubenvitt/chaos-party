/**
 * Eimerkette (MG-180) – Ansicht: in der Mitte der Brunnen, links und rechts je ein Baumhaus voller
 * Kerzen. Der Wasserstand im Eimer ist zu sehen, ein Loch erkennt man am Strahl.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arcPosition, arenaLayout, isMoving, type Side } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  compactPool,
  createCamera,
  type MinigameStage,
  type NodePool,
  PairMinigame,
  type PropPart,
  sideColor,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BucketBot } from './bot.ts';
import { EIMERKETTE_INFO as INFO } from './info.ts';
import { BUCKET_RULES as R, BucketLogic, type BucketEvent, type Carrier } from './logic.ts';

const WOODS = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
/** Höhe der Kerzen auf dem Baumhaus. */
const DECK = 2.1;

const WELL: readonly PropPart[] = [
  ['cyl', [1.7, 1.8, 0.8], '#9aa3b2', [0, 0.4, 0], MATT],
  ['cyl', [1.4, 1.4, 0.06], '#38b6e8', [0, 0.8, 0], { ...LACK, emissive: 0.3 }],
  ['cyl', [0.12, 0.12, 1.6], '#7a5230', [-0.75, 1.2, 0], MATT],
  ['cyl', [0.12, 0.12, 1.6], '#7a5230', [0.75, 1.2, 0], MATT],
  ['box', [2.1, 0.1, 0.75], '#e8574d', [0, 2.12, -0.3], { ...LACK, rot: [-0.6] }],
  ['box', [2.1, 0.1, 0.75], '#e8574d', [0, 2.12, 0.3], { ...LACK, rot: [0.6] }],
];
/** Baumhaus hinter dem Feldrand, Geländer in der Farbe des Teams. */
const house = (color: string): readonly PropPart[] => [
  ['cyl', [0.7, 0.95, DECK], '#7a5230', [0, DECK / 2, 0.9], MATT],
  ['box', [2.4, 0.16, 1.5], '#c98b4f', [0, DECK - 0.1, 0.6], MATT],
  ['box', [2.5, 0.14, 0.1], color, [0, DECK + 0.12, -0.12], LACK],
  ['ball', [2.6, 1.7, 1.6], '#4f9a3a', [0, DECK + 1.6, 1.5], MATT],
  ['ball', [1.7, 1.3, 1.4], '#63b04a', [-0.8, DECK + 1.2, 1.3], MATT],
  ['ball', [1.7, 1.3, 1.4], '#63b04a', [0.8, DECK + 1.2, 1.3], MATT],
];
const ZONE: readonly PropPart[] = [
  ['ring', [R.houseReach * 1.7, 0.1], '#ffffff', [0, 0.04, 0], { emissive: 0.5, detail: 36 }],
];
const CANDLE: readonly PropPart[] = [
  ['cyl', [0.17, 0.19, 0.4], '#fff3d6', [0, 0.2, 0], { ...LACK, detail: 12 }],
];
const FLAME: readonly PropPart[] = [
  ['ball', [0.3, 0.56, 0.3], '#ff7a1f', [0, 0, 0], { ...LACK, detail: 10, emissive: 0.9 }],
  ['ball', [0.17, 0.32, 0.17], '#fff3a0', [0, -0.04, -0.1], { ...LACK, detail: 8, emissive: 1 }],
];
const BUCKET: readonly PropPart[] = [
  ['cyl', [0.62, 0.46, 0.5], '#b7bfcc', [0, 0.25, 0], LACK],
  ['cyl', [0.66, 0.66, 0.06], '#7a8496', [0, 0.5, 0], LACK],
];
const WATER: readonly PropPart[] = [
  ['cyl', [0.56, 0.56, 0.12], '#38b6e8', [0, 0, 0], { ...LACK, emissive: 0.5 }],
];
const LEAK: readonly PropPart[] = [
  ['cyl', [0.12, 0.05, 0.9], '#38b6e8', [0, -0.35, -0.3], { ...LACK, emissive: 0.4, rot: [0.5] }],
  ['disc', [0.8], '#38b6e8', [0, -0.98, -0.5], { alpha: 0.6, detail: 16 }],
];

class Eimerkette extends PairMinigame<BucketLogic, BucketEvent> {
  private flames: NodePool<TransformNode> | null = null;
  private buckets: NodePool<TransformNode> | null = null;
  private waters: NodePool<TransformNode> | null = null;
  private leaks: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'eimer', BucketLogic, BucketBot);
  }

  protected async build(stage: MinigameStage, logic: BucketLogic) {
    createCamera(stage, 'fest', WOODS, {
      position: { x: 0, y: 9.2, z: -12.4 },
      target: { x: 0, y: 1.7, z: 1.6 },
    });
    await buildArena(stage, WOODS, { ort: 'wald', kulisse: false });
    buildProp(stage, 'brunnen', WELL, 0, { compact: true });
    const candles = await compactPool(stage, 'kerze', CANDLE, R.candles * 2);
    for (const side of [0, 1] as const) {
      const { x } = logic.house(side);
      buildProp(stage, 'baumhaus', house(sideColor(side)), side, { x, z: R.halfZ, compact: true });
      buildProp(stage, 'giesskreis', ZONE, side, { x, compact: true });
      buildEmblem(stage, side, { x, y: 0.05, z: 0, scale: 0.8 });
      for (let n = 0; n < R.candles; n++) {
        const at = this.candleAt(side, n);
        candles.acquire(side * 100 + n).position.set(at.x, DECK - 0.02, at.z);
      }
    }
    this.flames = await compactPool(stage, 'flamme', FLAME, R.candles * 2);
    this.buckets = await compactPool(stage, 'eimer', BUCKET, 6);
    this.waters = await compactPool(stage, 'wasser', WATER, 6);
    this.leaks = await compactPool(stage, 'loch', LEAK, 4);
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  private candleAt(side: Side, n: number) {
    const x = (side === 0 ? -1 : 1) * R.house;
    return { x: x - 0.95 + (n % 4) * 0.63, z: R.halfZ + 0.2 + Math.floor(n / 4) * 0.55 };
  }

  protected input(slot: Slot, input: MinigameInput, logic: BucketLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: BucketLogic) {
    const who = logic.carrier(slot);
    if (!who || who.water <= 0) return undefined;
    return who.hole ? 'Eimer leckt!' : 'voller Eimer';
  }

  protected onEvent(event: BucketEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'flare') return;
    if (event.type === 'spill') {
      fx.sound('splash', { volume: 0.5 });
      fx.burst('splash', { ...event.at, y: 0.3 }, '#38b6e8');
      return;
    }
    const { side, x, z } = event.who;
    switch (event.type) {
      case 'fill': {
        fx.sound('splash', { volume: 0.4, pitch: 1.4 });
        return;
      }
      case 'throw': {
        fx.sound('whoosh', { pitch: 0.9 });
        return;
      }
      case 'catch': {
        fx.sound('pop');
        fx.burst('splash', { x, y: 1.3, z }, '#38b6e8');
        return;
      }
      case 'poke': {
        fx.sound('hit', { pitch: 1.6 });
        fx.burst('impact', { x, y: 1, z });
        return;
      }
      case 'empty': {
        fx.sound('buzz', { volume: 0.4 });
        return;
      }
      case 'pour': {
        fx.sound('score', { pitch: 0.8 + event.out * 0.1 });
        const at = this.candleAt(side, 5);
        fx.burst('splash', { x: at.x, y: DECK + 0.3, z: at.z }, '#38b6e8');
        fx.burst('smoke', { x: at.x, y: DECK + 0.6, z: at.z });
      }
    }
  }

  protected sync(dt: number, logic: BucketLogic): void {
    const now = logic.clock.time;
    const pools = [this.flames, this.buckets, this.waters, this.leaks];
    for (const pool of pools) pool?.recycle();
    for (const side of [0, 1] as const) {
      for (let n = 0; n < logic.burning[side]; n++) {
        const at = this.candleAt(side, n);
        const flame = this.flames?.acquire(side * 100 + n);
        flame?.position.set(at.x, DECK + 0.6, at.z);
        flame?.scaling.set(1, 1 + Math.sin(now * 14 + n * 2) * 0.16, 1);
      }
    }
    for (const who of logic.carriers) {
      const state = { stunned: false, moving: isMoving(who) && now >= who.fillUntil };
      this.pose(who.slot, who, state, dt);
      if (who.water > 0 && !this.over) this.carry(who);
    }
    for (const bucket of logic.flying) {
      const share = (now - bucket.start) / (bucket.until - bucket.start);
      const p = arcPosition({ ...bucket.from, y: 1 }, bucket.at, share, 1.6);
      this.bucket(100 + bucket.id, p.x, p.y + 0.4, p.z, bucket.water);
    }
    for (const pool of pools) pool?.sweep();
  }

  /** Eimer vor dem Bauch. */
  private carry({ heading, hole, slot, water, x, z }: Carrier): void {
    const [ax, az] = [x + Math.sin(heading) * 0.55, z + Math.cos(heading) * 0.55];
    this.bucket(slot, ax, 0.75, az, water);
    if (hole) this.leaks?.acquire(slot).position.set(ax, 1, az);
  }

  private bucket(key: number, x: number, y: number, z: number, water: number): void {
    this.buckets?.acquire(key).position.set(x, y, z);
    this.waters?.acquire(key).position.set(x, y + 0.12 + water * 0.38, z);
  }
}

export const eimerkette: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Eimerkette(),
};
