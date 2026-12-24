/**
 * Grillmeister (MG-103) – Ansicht: ein runder Rost von oben. Die Farbe der Würstchen zeigt, was sie
 * wert sind; wer eines trägt, hält es für alle sichtbar über dem Kopf.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isStunned } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { GrillBot } from './bot.ts';
import { GRILLMEISTER_INFO as INFO } from './info.ts';
import {
  GRILL_RULES as R,
  GrillLogic,
  STUFEN,
  stufeOf,
  type Cook,
  type GrillEvent,
} from './logic.ts';

const GARDEN = arenaLayout({ form: 'rund', radius: R.radius });
const MATT = { finish: 'matt', detail: 36 } as const;
const LACK = { finish: 'lack', detail: 12 } as const;
const UP = Math.PI / 2;
const GRATE_Y = 0.16;

const GRILL: readonly PropPart[] = [
  ['cyl', [R.grate * 2 + 1, R.grate * 2 + 0.6, 0.14], '#3a3f4a', [0, 0.05, 0], MATT],
  ['cyl', [R.grate * 2 + 0.5, R.grate * 2 + 0.5, 0.02], '#6b2a1c', [0, 0.13, 0], MATT],
  ...[-3, -2, -1, 0, 1, 2, 3].map((n): PropPart => {
    const length = 2 * Math.sqrt((R.grate + 0.2) ** 2 - (n * 1.1) ** 2);
    return ['box', [0.09, 0.06, length], '#9aa3b2', [n * 1.1, 0.17, 0], MATT];
  }),
];
const GLOW: readonly PropPart[] = [
  ['disc', [R.hotRadius * 2], '#ff7a1a', [0, 0, 0], { emissive: 0.9, detail: 32 }],
  ['disc', [R.hotRadius * 1.2], '#ffd43b', [0, 0.01, 0], { emissive: 0.9, detail: 32 }],
];
const PLATE: readonly PropPart[] = [
  ['cyl', [2, 1.7, 0.12], SLOT_COLOR, [0, 0.08, 0], { ...LACK, detail: 28 }],
  ['cyl', [1.5, 1.5, 0.05], '#ffffff', [0, 0.15, 0], { ...LACK, detail: 28 }],
];
/** Würstchen in einer Farbe: ein Mesh, denn es liegen viele auf dem Rost. */
const sausage = (color: string): readonly PropPart[] => [
  ['cyl', [0.5, 0.5, 0.9], color, [0, 0, 0], { ...LACK, rot: [0, 0, UP] }],
  ['ball', [0.5], color, [-0.45, 0, 0], LACK],
  ['ball', [0.5], color, [0.45, 0, 0], LACK],
];
/** Roh, blass, braun, knusprig, verkohlt. */
const COLORS = ['#ffb3c1', '#f2a65a', '#c4622d', '#7a2e12', '#17130f'] as const;
const COAL = COLORS.length - 1;
const SPARK: readonly PropPart[] = [
  ['cyl', [0, 0.5, 0.6], '#ffe14d', [0, 0, 0], { ...LACK, detail: 4, emissive: 0.7 }],
];

class Grillmeister extends KitMinigame<GrillLogic, GrillEvent> {
  private readonly looks: NodePool<TransformNode>[] = [];
  private sparks: NodePool<TransformNode> | null = null;
  private glow: TransformNode | null = null;

  constructor() {
    super(INFO, 'grill', GrillLogic, GrillBot);
  }

  protected async build(stage: MinigameStage, logic: GrillLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', GARDEN, { zoom: 0.84 });
    await buildArena(stage, GARDEN, { ort: 'garten', kulisse: true });
    buildProp(stage, 'grillrost', GRILL, 0);
    this.glow = buildProp(stage, 'glut', GLOW, 0, { y: 0.145 });
    for (const color of COLORS) {
      this.looks.push(await mergedPool(stage, 'wuerstchen', sausage(color), R.sausages));
    }
    this.sparks = await mergedPool(stage, 'funke', SPARK, 4);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const plate = logic.cook(slot)?.plate ?? { x: 0, z: 0 };
      buildProp(stage, 'teller', PLATE, slot, { x: plate.x, z: plate.z, slotColor });
      const figure = await SlotFigure.create(stage, player, {
        ringRadius: 0.55,
        badgeHeight: 1.95,
      });
      figure.root.scaling.scaleInPlace(0.85);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: GrillLogic): GrillEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.grab(slot) : null;
  }

  protected override status(slot: Slot, logic: GrillLogic) {
    const holds = logic.cook(slot)?.holds;
    return typeof holds === 'number' ? stufeOf(holds).name : undefined;
  }

  protected override banner({ clock }: GrillLogic) {
    return clock.finale ? 'Alles zählt doppelt!' : undefined;
  }

  protected onEvent(event: GrillEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'hot') {
      fx.sound('whoosh', { volume: 0.3, pitch: 0.7 });
      return;
    }
    if (event.type === 'char') {
      const { x, z } = event.sausage;
      fx.sound('buzz', { volume: 0.25, pitch: 0.6 });
      fx.burst('smoke', { x, y: 0.6, z });
      return;
    }
    const { cook } = event;
    const at = { x: cook.x, y: 1.2, z: cook.z };
    const color = this.figures.get(cook.slot)?.player.color;
    switch (event.type) {
      case 'grab': {
        fx.sound('pop', { volume: 0.45 });
        return;
      }
      case 'miss': {
        fx.sound('tick', { volume: 0.2 });
        return;
      }
      case 'burnt': {
        fx.sound('buzz', { volume: 0.5 });
        fx.burst('smoke', at);
        return;
      }
      case 'steal': {
        fx.sound('whoosh', { volume: 0.6, pitch: 1.3 });
        fx.burst('impact', at, color);
        return;
      }
      case 'serve': {
        const top = event.points >= STUFEN[3].points;
        fx.sound(top ? 'score' : 'coin', { volume: 0.6 });
        fx.burst(top ? 'confetti' : 'sparkle', { ...cook.plate, y: 0.6 }, color);
      }
    }
  }

  protected sync(dt: number, logic: GrillLogic): void {
    const now = logic.clock.time;
    for (const pool of this.looks) pool.releaseAll();
    this.sparks?.releaseAll();
    const beat = 1 + Math.sin(now * 6) * 0.05;
    this.glow?.position.set(logic.hot.x, 0.145, logic.hot.z);
    this.glow?.scaling.setAll(beat);
    for (const item of logic.sausages) {
      if (!logic.lies(item)) continue;
      const burnt = item.burntAt !== null;
      const look = burnt ? COAL : STUFEN.indexOf(stufeOf(item.brown));
      const node = this.looks[look]?.acquire(item.id);
      node?.position.set(item.x, GRATE_Y + 0.27, item.z);
      if (node) node.rotation.y = item.turn;
      // Kurz vor dem Verkohlen zittert es.
      const nervous = !burnt && item.brown > 0.9;
      node?.scaling.setAll(nervous ? 1 + Math.sin(now * 40) * 0.08 : 1);
    }
    for (const cook of logic.cooks) this.syncCook(cook, now, dt);
  }

  private syncCook(cook: Cook, now: number, dt: number): void {
    const figure = this.figures.get(cook.slot);
    const stunned = isStunned(cook, now);
    const moving = !stunned && Math.hypot(cook.stickX, cook.stickY) > 0.1;
    figure?.place(cook.x, cook.z, cook.heading);
    figure?.show({ stunned, moving }, dt, this.over);
    if (cook.holds === null) return;
    const stufe = stufeOf(cook.holds);
    const node = this.looks[STUFEN.indexOf(stufe)]?.acquire(-cook.slot);
    const ahead = { x: Math.sin(cook.heading) * 0.75, z: Math.cos(cook.heading) * 0.75 };
    node?.position.set(cook.x + ahead.x, 1.05, cook.z + ahead.z);
    if (node) node.rotation.y = cook.heading;
    node?.scaling.setAll(0.9);
    if (now >= cook.safeUntil) return;
    // Gerade geklaut: So lange kann es niemand zurückholen.
    this.sparks?.acquire(cook.slot).position.set(cook.x + ahead.x, 1.7, cook.z + ahead.z);
  }
}

export const grillmeister: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Grillmeister(),
};
