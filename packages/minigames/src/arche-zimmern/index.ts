/**
 * Arche zimmern (MG-181) – Ansicht: ein Holzboot auf dem Teich. Jedes Leck spritzt so hoch, wie es
 * groß ist, und das Wasser im Boot steigt sichtbar über die Planken.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving, isStunned } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  CoopMinigame,
  createCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { ArkBot } from './bot.ts';
import { ARCHE_ZIMMERN_INFO as INFO } from './info.ts';
import { ARK_RULES as R, ArkLogic, type ArkEvent, type Leak, type Shipwright } from './logic.ts';

const BOAT = arenaLayout({
  form: 'insel',
  halfX: R.halfX + 0.5,
  halfZ: R.halfZ + 0.4,
  height: 0.9,
});
/** Bis dorthin reicht der Teich, dort stehen weder Laternen noch Bäume. */
const SHORE = { ...BOAT, area: { halfX: 11.5, halfZ: 7.4 } };
const TOP = BOAT.surfaceY + 0.04;
const [HX, HZ] = [R.halfX + 0.5, R.halfZ + 0.4];
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const WET = { ...LACK, emissive: 0.35 } as const;

const POND: readonly PropPart[] = [
  ['disc', [24], '#38a3d8', [0, 0.03, 0], { ...MATT, detail: 48, scale: [1, 0.62, 1] }],
];
/** Rumpf: Bordwand ringsum, spitzer Bug rechts, hinten ein kleines Haus. */
const HULL: readonly PropPart[] = [
  ['box', [HX * 2 + 0.4, 0.5, 0.24], '#a8683a', [0, 1.05, -HZ - 0.1], MATT],
  ['box', [HX * 2 + 0.4, 0.14, 0.34], '#e8574d', [0, 1.33, -HZ - 0.1], LACK],
  ['box', [HX * 2 + 0.4, 0.95, 0.24], '#a8683a', [0, 1.2, HZ + 0.1], MATT],
  ['box', [HX * 2 + 0.4, 0.14, 0.34], '#e8574d', [0, 1.7, HZ + 0.1], LACK],
  ['cyl', [HZ * 1.6, HZ * 1.2, 1.3], '#b87a48', [HX, 0.25, 0], { ...MATT, detail: 24 }],
  ['cyl', [HZ * 1.6, HZ * 1.2, 1.3], '#b87a48', [-HX, 0.25, 0], { ...MATT, detail: 24 }],
  ['box', [2.6, 1.5, 1], '#f3d9a4', [2.6, 1.9, HZ + 0.8], MATT],
  ['box', [3, 0.14, 0.9], '#e8574d', [2.6, 2.85, HZ + 0.5], { ...LACK, rot: [-0.5] }],
  ['box', [3, 0.14, 0.9], '#e8574d', [2.6, 2.85, HZ + 1.15], { ...LACK, rot: [0.5] }],
  ['cyl', [0.6, 0.6, 0.08], '#5fb8e8', [2, 2, HZ + 0.28], { ...LACK, rot: [Math.PI / 2] }],
  ['cyl', [0.6, 0.6, 0.08], '#5fb8e8', [3.2, 2, HZ + 0.28], { ...LACK, rot: [Math.PI / 2] }],
];
const PLANKS: readonly PropPart[] = [
  ['box', [HX * 2 - 0.1, 0.03, HZ * 2 - 0.1], '#d9a566', [0, TOP + 0.005, 0], MATT],
  ...Array.from({ length: 7 }, (_, n): PropPart => {
    return ['box', [HX * 2 - 0.3, 0.03, 0.05], '#8a5a3c', [0, TOP + 0.015, (n - 3) * 0.86], MATT];
  }),
];
const FLOOD: readonly PropPart[] = [
  ['box', [HX * 2 - 0.12, 1, HZ * 2 - 0.12], '#38b6e8', [0, -0.5, 0], { ...WET, alpha: 0.5 }],
];
/** Fontäne: der Strahl ist 1 hoch und wird mit der Größe des Lecks gestreckt. */
const jet = (wide: number): readonly PropPart[] => [
  ['disc', [wide * 2.6], '#2b2f4a', [0, 0.03, 0], MATT],
  ['cyl', [wide * 1.3, wide * 0.6, 1], '#7fd8ff', [0, 0.5, 0], WET],
  ['ball', [wide * 2, 0.34, wide * 2], '#d6f4ff', [0, 1, 0], WET],
];
const PATCH: readonly PropPart[] = [
  ['box', [1.1, 0.08, 0.34], '#ffd9a0', [0, 0.06, 0], { ...MATT, rot: [0, 0.7] }],
  ['box', [1.1, 0.08, 0.34], '#f5c883', [0, 0.1, 0], { ...MATT, rot: [0, -0.7] }],
];
const HAMMER: readonly PropPart[] = [
  ['cyl', [0.12, 0.12, 0.8], '#c98b4f', [0, 0.4, 0], MATT],
  ['box', [0.3, 0.3, 0.6], SLOT_COLOR, [0, 0.86, 0], LACK],
];
const PATCHES = 14;

class ArcheZimmern extends CoopMinigame<ArkLogic, ArkEvent> {
  private readonly hammers = new Map<Slot, TransformNode>();
  private small: NodePool<TransformNode> | null = null;
  private big: NodePool<TransformNode> | null = null;
  private patches: NodePool<TransformNode> | null = null;
  private flood: TransformNode | null = null;
  private sealed: Leak[] = [];

  constructor() {
    super(INFO, 'arche', ArkLogic, ArkBot);
  }

  protected async build(stage: MinigameStage, _logic: ArkLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', BOAT, { zoom: 0.8, targetY: 0.9 });
    await buildArena(stage, SHORE, { ort: 'teich', kulisse: false });
    buildProp(stage, 'teich', POND, 0);
    buildProp(stage, 'rumpf', HULL, 0, { compact: true });
    buildProp(stage, 'planken', PLANKS, 0, { compact: true });
    this.flood = buildProp(stage, 'bootswasser', FLOOD, 0, { hidden: true });
    this.small = await compactPool(stage, 'leck', jet(0.24), 6);
    this.big = await compactPool(stage, 'grossleck', jet(0.5), 6);
    this.patches = await compactPool(stage, 'flicken', PATCH, PATCHES);
    await this.addFigures(stage, { ringRadius: 0.5 });
    for (const { slot, color: slotColor } of ctx.players)
      this.hammers.set(
        slot,
        buildProp(stage, 'hammer', HAMMER, slot, { slotColor, compact: true }),
      );
  }

  protected input(slot: Slot, input: MinigameInput, logic: ArkLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: ArkLogic) {
    const who = logic.worker(slot);
    return who && isStunned(who, logic.clock.time) ? 'Aua, Daumen!' : undefined;
  }

  protected onEvent(event: ArkEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'leak': {
        const { big, x, z } = event.leak;
        fx.sound('splash', { volume: big ? 0.6 : 0.3, pitch: big ? 0.8 : 1.4 });
        fx.burst('splash', { x, y: TOP + 0.4, z }, '#7fd8ff');
        return;
      }
      case 'sealed': {
        const { big, x, z } = event.leak;
        this.sealed = [...this.sealed, event.leak].slice(-PATCHES);
        fx.sound('score', { pitch: big ? 0.9 : 1.3 });
        fx.burst('sparkle', { x, y: TOP + 0.6, z }, '#ffe14d');
        return;
      }
      case 'nail': {
        fx.sound('hit', { volume: 0.5, pitch: 1.5 });
        fx.burst('impact', { x: event.who.x, y: TOP + 0.5, z: event.who.z });
        return;
      }
      case 'thumb': {
        fx.sound('bump', { pitch: 0.8 });
        fx.burst('stars', { x: event.who.x, y: TOP + 1.3, z: event.who.z });
      }
    }
  }

  protected sync(dt: number, logic: ArkLogic): void {
    const now = logic.clock.time;
    for (const pool of [this.small, this.big, this.patches]) pool?.recycle();
    for (const { id, x, z } of this.sealed) this.patches?.acquire(id).position.set(x, TOP, z);
    for (const leak of logic.leaks) {
      const node = (leak.big ? this.big : this.small)?.acquire(leak.id);
      const full = (leak.big ? R.big : R.small).hits;
      const tall = (leak.big ? 1.9 : 0.9) * (0.45 + (0.55 * leak.left) / full);
      const grown = Math.min(1, (now - leak.at) * 5);
      node?.position.set(leak.x, TOP, leak.z);
      node?.scaling.set(1, tall * grown * (1 + Math.sin(now * 16 + leak.id) * 0.08) + 0.01, 1);
    }
    for (const pool of [this.small, this.big, this.patches]) pool?.sweep();
    this.flood?.setEnabled(logic.water > 0.5);
    this.flood?.position.set(0, TOP + 0.03 + logic.water * 0.0075, 0);
    if (this.flood) this.flood.scaling.y = 0.04 + logic.water * 0.0075;
    for (const who of logic.crew) this.work(who, now, dt);
  }

  private work(who: Shipwright, now: number, dt: number): void {
    const { heading, slot, x, z } = who;
    const stunned = isStunned(who, now);
    this.pose(slot, { x, z, heading, y: TOP }, { stunned, moving: isMoving(who) }, dt);
    const hammer = this.hammers.get(slot);
    const swing = Math.max(0, 1 - (now - who.swingAt) / 0.18);
    hammer?.setEnabled(!this.over);
    hammer?.position.set(
      x + Math.sin(heading + 0.7) * 0.5,
      TOP + 0.75,
      z + Math.cos(heading + 0.7) * 0.5,
    );
    hammer?.rotation.set(0.3 + swing * 1.5, heading, 0);
  }
}

export const archeZimmern: Sdk.MinigameModule = {
  info: INFO,
  create: () => new ArcheZimmern(),
};
