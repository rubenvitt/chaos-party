/**
 * Riesenhuhn (MG-167) – Ansicht: Die Kamera folgt dem großen Huhn über den Hof. Eier wackeln, bevor
 * sie platzen, ein Ring zeigt, wie weit es spritzt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isDashing, isMoving, isStunned } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  createCamera,
  type KitCamera,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  SoloMinigame,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { HenBot } from './bot.ts';
import { RIESENHUHN_INFO as INFO } from './info.ts';
import { HEN_RULES as R, HenLogic, type Chick, type HenEvent } from './logic.ts';

const YARD = arenaLayout({ form: 'insel', radius: R.radius + 0.5, height: 0.35 });
const TOP = YARD.surfaceY;
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
const HEN = 1.6;
const CHICK = 0.68;

const HEN_SUIT: readonly PropPart[] = [
  ['ball', [1.5, 1.2, 1.7], '#ffffff', [0, 0.95, -0.25], MATT],
  ['ball', [0.95, 0.7, 0.35], SLOT_COLOR, [0, 1.35, -1.05], { ...LACK, rot: [0.5] }],
  ['ball', [0.34, 0.6, 1], '#f1ece0', [-0.78, 1, -0.2], MATT],
  ['ball', [0.34, 0.6, 1], '#f1ece0', [0.78, 1, -0.2], MATT],
  ['ball', [0.14, 0.4, 0.3], '#e8392e', [0, 2.3, 0.05], LACK],
  ['ball', [0.14, 0.34, 0.26], '#e8392e', [0, 2.2, -0.2], LACK],
  ['cyl', [0, 0.26, 0.4], '#ff9a3c', [0, 1.55, 0.68], { ...LACK, rot: [Math.PI / 2] }],
];
const CHICK_SUIT: readonly PropPart[] = [
  ['ball', [1.1, 0.95, 1.05], '#ffe14d', [0, 0.6, -0.08], MATT],
  ['ball', [0.24, 0.4, 0.6], '#ffd43b', [-0.6, 0.65, 0], MATT],
  ['ball', [0.24, 0.4, 0.6], '#ffd43b', [0.6, 0.65, 0], MATT],
  ['cyl', [0, 0.2, 0.3], '#ff9a3c', [0, 1.2, 0.62], { ...LACK, rot: [Math.PI / 2] }],
];
const EGG: readonly PropPart[] = [
  ['ball', [0.62, 0.82, 0.62], '#fff3dc', [0, 0.4, 0], { ...LACK, emissive: 0.15 }],
  ['ball', [0.16], '#e8574d', [0.2, 0.52, 0.22], MATT],
  ['ball', [0.13], '#e8574d', [-0.24, 0.36, 0.2], MATT],
  ['ball', [0.13], '#e8574d', [0.02, 0.66, -0.2], MATT],
];
const RANGE: readonly PropPart[] = [
  ['ring', [R.blast * 2, 0.1], '#ff6b3c', [0, 0.05, 0], { ...LACK, detail: 40, emissive: 0.6 }],
];
const SPLAT: readonly PropPart[] = [
  ['disc', [1.7], '#fff3dc', [0, 0.04, 0], { ...MATT, detail: 20 }],
  ['ball', [0.62, 0.3, 0.62], '#ffb52e', [0, 0.08, 0], { ...LACK, emissive: 0.2 }],
];
const GRAIN: readonly PropPart[] = [
  ['ball', [0.24, 0.16, 0.34], '#ffb52e', [-0.12, 0.1, 0], { ...LACK, emissive: 0.4, detail: 8 }],
  ['ball', [0.24, 0.16, 0.34], '#ffb52e', [0.14, 0.1, 0.1], { ...LACK, emissive: 0.4, detail: 8 }],
  ['ball', [0.22, 0.16, 0.3], '#ffb52e', [0.02, 0.1, -0.2], { ...LACK, emissive: 0.4, detail: 8 }],
];

class Riesenhuhn extends SoloMinigame<HenLogic, HenEvent> {
  private readonly suits = new Map<Slot, TransformNode>();
  private readonly pools = new Map<'ei' | 'kreis' | 'korn' | 'klecks', NodePool<TransformNode>>();
  private splats: { readonly id: number; readonly until: number; x: number; z: number }[] = [];
  private view: KitCamera | null = null;
  private serial = 0;

  constructor() {
    super(INFO, 'huhn', HenLogic, HenBot);
  }

  protected async build(stage: MinigameStage, logic: HenLogic, ctx: Sdk.MinigameContext) {
    this.view = createCamera(stage, 'verfolger', YARD, { zoom: 1.08 });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    this.pools.set('ei', await compactPool(stage, 'eierbombe', EGG, 4));
    this.pools.set('kreis', await mergedPool(stage, 'spritzkreis', RANGE, 4));
    this.pools.set('korn', await mergedPool(stage, 'korn', GRAIN, R.maxGrains));
    this.pools.set('klecks', await compactPool(stage, 'eiklecks', SPLAT, 4));
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const solo = logic.isSolo(slot);
      await stage.pace();
      const look = { slotColor, compact: true, scale: solo ? HEN : CHICK };
      const parts = solo ? HEN_SUIT : CHICK_SUIT;
      this.suits.set(slot, buildProp(stage, solo ? 'huhn' : 'kueken', parts, slot, look));
      const options = { ringRadius: solo ? 0.9 : 0.5, badgeHeight: solo ? 4.3 : 2 };
      const figure = await SlotFigure.create(stage, player, options);
      figure.root.scaling.scaleInPlace(solo ? HEN : CHICK);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: HenLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: HenLogic) {
    const chick = logic.chick(slot);
    if (chick) return isStunned(chick, logic.clock.time) ? 'bekleckert!' : undefined;
    return logic.belly > 0 ? `Eier im Bauch: ${String(logic.belly)}` : 'kein Ei da';
  }

  protected onEvent(event: HenEvent, fx: Sdk.MinigameFx, logic: HenLogic): void {
    switch (event.type) {
      case 'lay': {
        fx.sound('pop', { pitch: 0.6 });
        return;
      }
      case 'burst': {
        const { x, z } = event.at;
        this.splats.push({ id: this.serial++, until: logic.clock.time + 1.4, x, z });
        fx.sound('splash', { volume: 0.6 });
        fx.burst('splash', { x, y: TOP + 0.4, z }, '#ffb52e');
        fx.shake(0.08);
        return;
      }
      case 'grain': {
        fx.sound('tick', { volume: 0.5, pitch: 1.5 });
        return;
      }
      case 'flutter': {
        fx.sound('whoosh', { volume: 0.25, pitch: 1.7 });
        return;
      }
      case 'splat': {
        fx.sound('hit', { pitch: 1.2 });
        fx.burst('stars', { x: event.who.x, y: TOP + 1.2, z: event.who.z });
      }
    }
  }

  protected sync(dt: number, logic: HenLogic): void {
    const { chicks, hen } = logic;
    const now = logic.clock.time;
    this.view?.follow([hen, hen, ...chicks], dt);
    this.fill('ei', logic.eggs, (node, egg) => {
      const left = Math.max(0, egg.burstAt - now) / R.fuseS;
      node.scaling.setAll(1 + (1 - left) * 0.35);
      node.rotation.z = Math.sin(now * 30) * 0.25 * (1 - left);
    });
    this.fill('kreis', logic.eggs);
    this.fill('korn', logic.grains);
    this.splats = this.splats.filter(({ until }) => now < until);
    this.fill('klecks', this.splats);
    this.syncBird(logic.solo, hen.x, hen.z, hen.heading, 0);
    this.figures.get(logic.solo)?.show({ stunned: false, moving: isMoving(hen) }, dt, this.over);
    for (const chick of chicks) this.syncChick(chick, dt, now);
  }

  private fill<T extends { readonly id: number; readonly x: number; readonly z: number }>(
    kind: 'ei' | 'kreis' | 'korn' | 'klecks',
    items: readonly T[],
    look?: (node: TransformNode, item: T) => void,
  ): void {
    const pool = this.pools.get(kind);
    if (!pool) return;
    for (const item of items) {
      const node = pool.acquire(item.id);
      node.position.set(item.x, TOP, item.z);
      look?.(node, item);
    }
    pool.retain(new Set(items.map(({ id }) => id)));
  }

  private syncChick(chick: Chick, dt: number, now: number): void {
    const stunned = isStunned(chick, now) && !this.over;
    const flutters = isDashing(chick, now);
    this.syncBird(chick.slot, chick.x, chick.z, chick.heading, flutters ? 0.4 : 0);
    const figure = this.figures.get(chick.slot);
    figure?.show({ stunned, moving: isMoving(chick), dashing: flutters }, dt, this.over);
  }

  private syncBird(slot: Slot, x: number, z: number, heading: number, lift: number): void {
    const turn = this.over ? Math.PI : heading;
    this.figures.get(slot)?.place(x, z, turn, TOP + lift);
    const suit = this.suits.get(slot);
    suit?.position.set(x, TOP + lift, z);
    if (suit) suit.rotation.y = turn;
  }
}

export const riesenhuhn: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Riesenhuhn(),
};
