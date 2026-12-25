/**
 * Ballon am Seil (MG-186) – Ansicht: Der Ballon schwebt über der Wiese, sein Schatten zeigt, wo er
 * steht. Jedes Seil ist gespannt oder hängt durch, und wer kaum noch Griff hat, dessen Seil wird rot.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, polar } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  CoopMinigame,
  createCamera,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotPools,
  spanBetween,
  symbolPool,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RopeBot } from './bot.ts';
import { BALLON_SEILE_INFO as INFO } from './info.ts';
import { ROPE_RULES as R, RopeLogic, type Rope, type RopeEvent } from './logic.ts';

const LAWN = arenaLayout({ form: 'rund', radius: R.radius + 0.9 });
const MATT = { finish: 'matt', detail: 18 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;
/** Höhe des Korbs. */
const BASKET = 1.7;

const RING: readonly PropPart[] = [
  ['disc', [R.ring * 2], '#fff3a0', [0, 0.03, 0], { emissive: 0.5, alpha: 0.6, detail: 40 }],
  ['ring', [R.ring * 2, 0.14], '#ffb52e', [0, 0.05, 0], { ...LACK, emissive: 0.5, detail: 40 }],
];
const CALM: readonly PropPart[] = [
  ['ring', [R.ring * 2 + 0.5, 0.16], '#2fb344', [0, 0.06, 0], { emissive: 0.8, detail: 40 }],
];
const SHADOW: readonly PropPart[] = [
  ['disc', [1.15], '#2b2f4a', [0, 0.07, 0], { alpha: 0.55, detail: 24 }],
];
/** Heißluftballon in Streifen; Ursprung am Boden des Korbs. */
const BALLOON: readonly PropPart[] = [
  ['box', [0.95, 0.7, 0.95], '#a8683a', [0, 0.35, 0], MATT],
  ['box', [1.1, 0.14, 1.1], '#8a5a3c', [0, 0.72, 0], MATT],
  ...[-0.42, 0.42].flatMap((x) =>
    [-0.42, 0.42].map((z): PropPart => ['cyl', [0.05, 0.05, 1], '#8a5a3c', [x, 1.2, z], MATT]),
  ),
  ['ball', [2.9, 2.9, 2.9], '#e8574d', [0, 3, 0], LACK],
  ['ball', [3, 2.86, 1.5], '#fffaf0', [0, 3, 0], LACK],
  ['ball', [1.5, 2.86, 3], '#fffaf0', [0, 3, 0], LACK],
  ['cyl', [1.5, 0.8, 0.5], '#e8574d', [0, 1.75, 0], LACK],
  ['ball', [0.4], '#ffd43b', [0, 4.45, 0], LACK],
];
const ROPE: readonly PropPart[] = [['box', [0.09, 0.09, 1], '#fff3d6', [0, 0, 0], MATT]];
const STRAINED: readonly PropPart[] = [
  ['box', [0.14, 0.14, 1], '#ff4d3a', [0, 0, 0], { ...MATT, emissive: 0.6 }],
];
const PEG: readonly PropPart[] = [['cyl', [1.2, 1.3, 0.12], SLOT_COLOR, [0, 0.06, 0], LACK]];
const FLAG: readonly PropPart[] = [
  ['cyl', [0.08, 0.1, 2.4], '#dfe6ef', [0, 1.2, 0], MATT],
  ['box', [0.06, 0.5, 1], '#5fb8e8', [0, 2.1, 0.5], LACK],
];

interface Line {
  readonly loose: TransformNode;
  readonly tight: TransformNode;
}

class BallonSeile extends CoopMinigame<RopeLogic, RopeEvent> {
  private readonly lines = new Map<Slot, Line>();
  private stars: SlotPools | null = null;
  private balloon: TransformNode | null = null;
  private shadow: TransformNode | null = null;
  private calm: TransformNode | null = null;
  private flag: TransformNode | null = null;

  constructor() {
    super(INFO, 'ballon', RopeLogic, RopeBot);
  }

  protected async build(stage: MinigameStage, logic: RopeLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', LAWN, {
      position: { x: 0, y: 11.4, z: -13.2 },
      target: { x: 0, y: 1.6, z: 0.2 },
    });
    await buildArena(stage, LAWN, { ort: 'garten', kulisse: true });
    buildProp(stage, 'landekreis', RING, 0);
    this.calm = buildProp(stage, 'ruhekreis', CALM, 0, { hidden: true });
    this.shadow = buildProp(stage, 'ballonschatten', SHADOW, 0);
    this.balloon = buildProp(stage, 'heissluftballon', BALLOON, 0, { compact: true });
    this.flag = buildProp(stage, 'windfahne', FLAG, 0, { x: 6.3, z: 3.2, compact: true });
    const look = { radius: 0.62, depth: 0.22, emissive: 0.35 };
    this.stars = await SlotPools.create(ctx.players, (player) =>
      symbolPool(stage, 'ballonstern', player, look, 1),
    );
    for (const { slot, color: slotColor } of ctx.players) {
      const { x = 0, z = 0 } = logic.rope(slot) ?? {};
      buildProp(stage, 'standplatz', PEG, slot, { slotColor, x, z });
      this.lines.set(slot, {
        loose: buildProp(stage, 'seil', ROPE, slot),
        tight: buildProp(stage, 'seil-gespannt', STRAINED, slot, { hidden: true }),
      });
    }
    await this.addFigures(stage);
  }

  protected input(slot: Slot, input: MinigameInput, logic: RopeLogic) {
    if (input.type !== 'press' && input.type !== 'release') return null;
    return input.button === 'a' ? logic.hold(slot, input.type === 'press') : null;
  }

  protected override status(slot: Slot, logic: RopeLogic) {
    const rope = logic.rope(slot);
    if (!rope) return undefined;
    if (logic.clock.time < rope.slipUntil) return 'rutscht ab!';
    return rope.grip < 0.35 ? 'lass kurz los' : undefined;
  }

  protected onEvent(event: RopeEvent, fx: Sdk.MinigameFx, logic: RopeLogic): void {
    const { x, z } = logic.balloon;
    switch (event.type) {
      case 'star': {
        fx.sound('coin');
        fx.burst('sparkle', { ...event.star, y: BASKET }, '#ffe14d');
        return;
      }
      case 'slip': {
        fx.sound('fall', { volume: 0.5 });
        fx.burst('dust', { x: event.rope.x, y: 0.8, z: event.rope.z });
        return;
      }
      case 'rescue': {
        fx.sound('tick', { volume: 0.5, pitch: 1.3 });
        return;
      }
      case 'tip': {
        fx.sound('bump');
        fx.burst('smoke', { x, y: BASKET, z });
        fx.shake(0.1);
        return;
      }
      case 'second': {
        fx.sound('tick', { volume: 0.3, pitch: 1.8 });
      }
    }
  }

  protected sync(dt: number, logic: RopeLogic): void {
    const now = logic.clock.time;
    const { balloon, wind } = logic;
    const tipping = now < logic.tipUntil;
    const wobble = tipping ? Math.sin(now * 13) * 0.3 : 0;
    this.balloon?.position.set(balloon.x, BASKET + Math.sin(now * 1.7) * 0.08, balloon.z);
    this.balloon?.rotation.set(balloon.vz * 0.05 + wobble, 0, -balloon.vx * 0.05 + wobble);
    this.shadow?.position.set(balloon.x, 0, balloon.z);
    this.calm?.setEnabled(logic.centred && !tipping && !this.over);
    if (this.flag && Math.hypot(wind.x, wind.z) > 0.1)
      this.flag.rotation.y = Math.atan2(wind.x, wind.z);
    this.stars?.recycle();
    for (const { id, slot, x, z } of logic.stars) {
      const star = this.stars?.acquire(slot, id);
      star?.position.set(x, 0.5 + Math.sin(now * 4 + id) * 0.12, z);
      star?.rotation.set(0, Math.sin(now * 2 + id) * 0.5, 0);
    }
    this.stars?.sweep();
    for (const rope of logic.ropes) this.syncRope(rope, logic, dt);
  }

  private syncRope(rope: Rope, logic: RopeLogic, dt: number): void {
    const { angle, grip, slot, x, z } = rope;
    const { balloon, clock } = logic;
    const pulls = logic.pulls(rope) && !this.over;
    const lean = pulls ? 0.3 : 0;
    const at = polar(angle, R.radius + lean);
    const heading = Math.atan2(balloon.x - x, balloon.z - z);
    const stunned = clock.time < rope.slipUntil;
    this.pose(slot, { ...at, heading, y: 0.12 }, { stunned, moving: pulls }, dt);
    const line = this.lines.get(slot);
    if (!line) return;
    const hot = grip < 0.35 || stunned;
    line.loose.setEnabled(!hot);
    line.tight.setEnabled(hot);
    const hand = polar(angle, R.radius - 0.35);
    const node = hot ? line.tight : line.loose;
    spanBetween(node, { ...hand, y: 1.05 }, { x: balloon.x, y: BASKET + 0.3, z: balloon.z });
    if (pulls) node.scaling.x = node.scaling.y = 1.5;
  }
}

export const ballonSeile: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BallonSeile(),
};
