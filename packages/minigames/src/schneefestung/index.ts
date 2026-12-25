/**
 * Schneefestung (MG-169) – Ansicht: vorn die Werfenden, dahinter die Mauer aus Schneeziegeln, ein
 * Laufgang und fünf Schneemänner mit Hut.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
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
import { SnowBot } from './bot.ts';
import { SCHNEEFESTUNG_INFO as INFO } from './info.ts';
import { segmentX, SNOW_RULES as R, SnowLogic, type SnowEvent } from './logic.ts';

const FIELD = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.4, halfZ: 5.6 });
const SNOW = '#f4faff';
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const WIDTH = (R.halfX * 2) / R.segments;
const BRICK_H = 0.42;

const GROUND: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 0.6, 0.06, 11], '#b9d8f0', [0, 0.04, 0], MATT],
  ['box', [R.halfX * 2 + 0.6, 0.07, 1.3], '#8fbbe0', [0, 0.05, R.laneZ], MATT],
  ['box', [R.halfX * 2 + 0.6, 0.07, 0.1], '#ffffff', [0, 0.06, R.frontZ + 1.9], MATT],
];
/** Eine Lage: zwei Ziegel nebeneinander. */
const COURSE: readonly PropPart[] = [-1, 1].map((side): PropPart => {
  const look = { ...MATT, emissive: 0.2 };
  return ['box', [WIDTH / 2 - 0.08, BRICK_H - 0.05, 0.6], SNOW, [(side * WIDTH) / 4, 0, 0], look];
});
const SNOWMAN: readonly PropPart[] = [
  ['ball', [1.1], SNOW, [0, 0.5, 0], { ...MATT, emissive: 0.2 }],
  ['ball', [0.76], SNOW, [0, 1.25, 0], { ...MATT, emissive: 0.2 }],
  ['cyl', [0, 0.14, 0.4], '#ff9a3c', [0, 1.25, -0.5], { ...LACK, rot: [-Math.PI / 2] }],
  ['ball', [0.1], '#2b3142', [-0.15, 1.38, -0.34], MATT],
  ['ball', [0.1], '#2b3142', [0.15, 1.38, -0.34], MATT],
];
const HAT: readonly PropPart[] = [
  ['cyl', [0.86, 0.86, 0.08], '#3a3f55', [0, 0, 0], LACK],
  ['cyl', [0.52, 0.56, 0.5], '#3a3f55', [0, 0.27, 0], LACK],
  ['cyl', [0.58, 0.58, 0.12], '#e8574d', [0, 0.1, 0], LACK],
];
const BALL: readonly PropPart[] = [
  ['ball', [0.42], '#ffffff', [0, 0, 0], { ...MATT, emissive: 0.4 }],
];
const GLOVES: readonly PropPart[] = [
  ['box', [R.arms * 2, 0.06, 0.14], SLOT_COLOR, [0, 0.12, -0.55], { ...LACK, emissive: 0.5 }],
  ['ball', [0.36], SLOT_COLOR, [-R.arms, 0.9, -0.3], LACK],
  ['ball', [0.36], SLOT_COLOR, [R.arms, 0.9, -0.3], LACK],
];
const HEAP: readonly PropPart[] = [
  ['ball', [0.4, 0.34, 0.4], '#ffffff', [0, 0, 0], { ...MATT, emissive: 0.3 }],
];

interface Front {
  readonly bricks: readonly TransformNode[];
  readonly hat: TransformNode;
}

class Schneefestung extends SoloMinigame<SnowLogic, SnowEvent> {
  private fronts: readonly Front[] = [];
  private balls: NodePool<TransformNode> | null = null;
  private heap: NodePool<TransformNode> | null = null;
  private gloves: TransformNode | null = null;

  constructor() {
    super(INFO, 'festung', SnowLogic, SnowBot);
  }

  protected async build(stage: MinigameStage, logic: SnowLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', FIELD, { zoom: 0.92, targetY: 0.2 });
    await buildArena(stage, FIELD, { ort: 'wald', kulisse: true });
    buildProp(stage, 'schneefeld', GROUND, 0);
    const fronts: Front[] = [];
    for (let index = 0; index < R.segments; index++) {
      const x = segmentX(index);
      await stage.pace();
      buildProp(stage, 'schneemann', SNOWMAN, index, { x, z: R.hatZ, compact: true });
      const bricks = Array.from({ length: R.bricks }, (_, n) => {
        const at = { x, y: 0.26 + n * BRICK_H, z: R.wallZ, compact: true };
        return buildProp(stage, 'schneeziegel', COURSE, index * 10 + n, at);
      });
      const hat = buildProp(stage, 'hut', HAT, index, { x, y: 1.62, z: R.hatZ, compact: true });
      fronts.push({ bricks, hat });
    }
    this.fronts = fronts;
    this.balls = await mergedPool(stage, 'schneeball', BALL, 6);
    this.heap = await mergedPool(stage, 'schneevorrat', HEAP, R.maxSnow);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const solo = logic.isSolo(slot);
      if (solo) this.gloves = buildProp(stage, 'fangarme', GLOVES, slot, { slotColor });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SnowLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    if (input.type === 'pick' || input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: SnowLogic) {
    if (slot !== logic.solo) return undefined;
    if (logic.guard.patching) return 'flickt';
    return logic.snow > 0 ? `Schnee für ${String(logic.snow)}` : 'kein Schnee da';
  }

  protected onEvent(event: SnowEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'throw': {
        fx.sound('whoosh', { volume: 0.35, pitch: 1.3 });
        return;
      }
      case 'wall': {
        fx.sound('bump', { volume: 0.6, pitch: event.open ? 0.7 : 1.1 });
        fx.burst('dust', { x: event.x, y: 0.7, z: R.wallZ }, SNOW);
        return;
      }
      case 'catch': {
        fx.sound('coin');
        fx.burst('sparkle', { x: event.x, y: 1, z: R.laneZ }, '#ffffff');
        return;
      }
      case 'hat': {
        fx.sound('hit', { pitch: 1.3 });
        fx.burst('stars', { x: event.x, y: 1.9, z: R.hatZ });
        fx.shake(0.1);
        return;
      }
      case 'patch': {
        fx.sound('pop', { pitch: 0.7 });
        fx.burst('dust', { x: event.x, y: 0.8, z: R.wallZ }, SNOW);
      }
    }
  }

  protected sync(dt: number, logic: SnowLogic): void {
    const now = logic.clock.time;
    const { guard } = logic;
    for (const [index, segment] of logic.wall.entries()) {
      const front = this.fronts[index];
      if (!front) continue;
      const growing = guard.patching && logic.front === segment ? guard.progress : 0;
      for (const [n, brick] of front.bricks.entries()) {
        const share = n < segment.bricks ? 1 : n === segment.bricks ? growing : 0;
        brick.setEnabled(share > 0.05);
        brick.scaling.setAll(share);
      }
      front.hat.setEnabled(logic.hasHat(segment));
    }
    const live = new Set<number>();
    for (const { id, x, z } of logic.balls) {
      live.add(id);
      this.balls?.acquire(id).position.set(x, 1.15, z);
    }
    this.balls?.retain(live);
    const stock = new Set(Array.from({ length: logic.snow }, (_, n) => n));
    for (const n of stock) {
      const at = [guard.x - 0.55 + (n % 3) * 0.32, 0.2 + Math.floor(n / 3) * 0.28, R.laneZ + 0.6];
      this.heap?.acquire(n).position.set(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0);
    }
    this.heap?.retain(stock);
    const bent = guard.patching && !this.over;
    const catcher = this.figures.get(logic.solo);
    catcher?.place(guard.x, R.laneZ, Math.PI);
    if (catcher) catcher.root.rotation.x = bent ? 0.5 + Math.sin(now * 12) * 0.1 : 0;
    const runs = !bent && Math.abs(guard.stickX) > 0.15;
    catcher?.show({ stunned: false, moving: runs }, dt, this.over);
    // Bückt sie sich zum Flicken, sind die Fangarme weg.
    this.gloves?.setEnabled(!bent && !this.over);
    this.gloves?.position.set(guard.x, 0, R.laneZ);
    for (const who of logic.throwers) {
      const figure = this.figures.get(who.slot);
      figure?.place(who.x, R.frontZ + who.z, this.over ? Math.PI : who.heading);
      figure?.show({ stunned: false, moving: isMoving(who) }, dt, this.over);
    }
  }
}

export const schneefestung: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Schneefestung(),
};
