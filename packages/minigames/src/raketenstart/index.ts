/**
 * Raketenstart (MG-190) – Ansicht: das Schaltpult vor der Rakete, je Platz eine Lampe mit dem
 * Buchstaben des Hebels. Eine Zündschnur brennt von rechts zur Rakete: Kommt der Funke an, ist Start.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  CoopMinigame,
  createCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LaunchBot } from './bot.ts';
import { RAKETENSTART_INFO as INFO } from './info.ts';
import { LAUNCH_RULES as R, LaunchLogic, type LaunchEvent, type Pilot } from './logic.ts';

const ATTIC = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 3.8 });
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
const GLOW = { finish: 'lack', emissive: 0.9 } as const;
const SEAT = 2.5;
const [DESK_Z, STAND_Z, ROCKET_Z] = [-0.7, -2, 1.7];
/** Zündschnur: beginnt rechts und endet an der Rakete. */
const [FUSE_X, FUSE_Y] = [6.2, 3.5];

const DESK: readonly PropPart[] = [
  ['box', [SEAT * 4 + 0.4, 0.85, 0.7], '#8a5a3c', [0, 0.42, DESK_Z], MATT],
  ['box', [SEAT * 4 + 0.7, 0.12, 0.95], '#ffd9a0', [0, 0.9, DESK_Z], LACK],
];
const PAD: readonly PropPart[] = [
  ['cyl', [2.6, 3, 0.3], '#8c97a8', [0, 0.15, 0], { ...MATT, detail: 28 }],
  ['ring', [2.3, 0.14], '#ffd43b', [0, 0.32, 0], { ...LACK, detail: 32 }],
];
const ROCKET: readonly PropPart[] = [
  ['cyl', [1.2, 1.3, 2.4], '#ffffff', [0, 1.7, 0], LACK],
  ['cyl', [0, 1.2, 1.2], '#e8392e', [0, 3.5, 0], LACK],
  ['cyl', [1.32, 1.32, 0.3], '#e8392e', [0, 0.95, 0], LACK],
  ['cyl', [0.56, 0.56, 0.1], '#5fb8e8', [0, 2.3, -0.6], { ...LACK, rot: [Math.PI / 2] }],
  ['ring', [0.62, 0.12], '#ffd43b', [0, 2.3, -0.62], { ...LACK, rot: [Math.PI / 2] }],
  ['box', [0.14, 1, 0.9], '#e8392e', [-0.8, 0.8, 0], { ...LACK, rot: [0, 0, -0.35] }],
  ['box', [0.14, 1, 0.9], '#e8392e', [0.8, 0.8, 0], { ...LACK, rot: [0, 0, 0.35] }],
  ['cyl', [0.8, 0.5, 0.4], '#5a6478', [0, 0.35, 0], LACK],
];
const FLAME: readonly PropPart[] = [
  ['cyl', [0.9, 0, 1.5], '#ff7a1f', [0, -0.6, 0], GLOW],
  ['cyl', [0.5, 0, 1], '#fff3a0', [0, -0.35, -0.12], GLOW],
];
const FUSE: readonly PropPart[] = [['box', [1, 0.12, 0.12], '#c9a26a', [0.5, 0, 0], MATT]];
/** Marken für 3, 2 und 1 an der Schnur. */
const MARK: readonly PropPart[] = [
  ['ball', [0.34], '#ffffff', [0, 0, 0], { ...LACK, emissive: 0.4 }],
];
const SPARK: readonly PropPart[] = [
  ['ball', [0.5], '#ffb52e', [0, 0, 0], GLOW],
  ['ball', [0.24, 0.7, 0.24], '#fff3a0', [0, 0.1, -0.1], GLOW],
];
/** Buchstaben aus Klötzen, dazu eine eigene Form: A rund und blau, B eckig und orange. */
const LAMP_A: readonly PropPart[] = [
  ['cyl', [1.25, 1.25, 0.16], '#2f7de1', [0, 0, 0.1], { ...GLOW, detail: 28, rot: [Math.PI / 2] }],
  ['box', [0.15, 0.78, 0.1], '#ffffff', [-0.16, 0, 0], { ...GLOW, rot: [0, 0, -0.36] }],
  ['box', [0.15, 0.78, 0.1], '#ffffff', [0.16, 0, 0], { ...GLOW, rot: [0, 0, 0.36] }],
  ['box', [0.34, 0.12, 0.1], '#ffffff', [0, -0.12, 0], GLOW],
];
const LAMP_B: readonly PropPart[] = [
  ['box', [1.15, 1.15, 0.16], '#f07a1f', [0, 0, 0.1], GLOW],
  ['box', [0.15, 0.78, 0.1], '#ffffff', [-0.22, 0, 0], GLOW],
  ...[0.33, 0, -0.33].map((y): PropPart => ['box', [0.4, 0.12, 0.1], '#ffffff', [0, y, 0], GLOW]),
  ['box', [0.14, 0.26, 0.1], '#ffffff', [0.22, 0.17, 0], GLOW],
  ['box', [0.14, 0.26, 0.1], '#ffffff', [0.22, -0.17, 0], GLOW],
];
const POST: readonly PropPart[] = [
  ['cyl', [0.1, 0.14, 1.3], '#5a6478', [0, 1.6, 0], MATT],
  ['box', [0.5, 0.14, 0.4], '#2b2f4a', [0.75, 1, -0.1], MATT],
];
const HANDLE: readonly PropPart[] = [
  ['cyl', [0.1, 0.1, 0.6], '#dfe6ef', [0, 0.3, 0], LACK],
  ['ball', [0.28], '#e8392e', [0, 0.64, 0], LACK],
];
const DONE: readonly PropPart[] = [
  ['box', [0.2, 0.6, 0.12], '#2fb344', [-0.28, -0.1, 0], { ...GLOW, rot: [0, 0, 0.8] }],
  ['box', [0.2, 1.05, 0.12], '#2fb344', [0.18, 0.08, 0], { ...GLOW, rot: [0, 0, -0.65] }],
];
const WRONG: readonly PropPart[] = [0.78, -0.78].map((turn): PropPart => {
  return ['box', [0.2, 1.1, 0.12], '#e8392e', [0, 0, 0], { ...GLOW, rot: [0, 0, turn] }];
});

type Lamp = 'a' | 'b' | 'gezogen' | 'falsch';

class Raketenstart extends CoopMinigame<LaunchLogic, LaunchEvent> {
  private readonly lamps = new Map<Lamp, NodePool<TransformNode>>();
  private handles: NodePool<TransformNode> | null = null;
  private rocket: TransformNode | null = null;
  private flame: TransformNode | null = null;
  private fuse: TransformNode | null = null;
  private spark: TransformNode | null = null;

  constructor() {
    super(INFO, 'rakete', LaunchLogic, LaunchBot);
  }

  protected async build(stage: MinigameStage, logic: LaunchLogic) {
    createCamera(stage, 'fest', ATTIC, {
      position: { x: 0, y: 5.6, z: -11.6 },
      target: { x: 0, y: 2.1, z: 0.4 },
    });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true });
    buildProp(stage, 'schaltpult', DESK, 0);
    buildProp(stage, 'startplatz', PAD, 0, { z: ROCKET_Z });
    this.rocket = buildProp(stage, 'rakete', ROCKET, 0, { z: ROCKET_Z, compact: true });
    this.flame = buildProp(stage, 'raketenfeuer', FLAME, 0, { hidden: true });
    this.fuse = buildProp(stage, 'zuendschnur', FUSE, 0, { y: FUSE_Y, z: ROCKET_Z });
    this.spark = buildProp(stage, 'funke', SPARK, 0, { hidden: true });
    for (let n = 0; n < R.beats; n++)
      buildProp(stage, 'zaehlmarke', MARK, n, {
        ...{ x: FUSE_X * (1 - n / R.beats), y: FUSE_Y, z: ROCKET_Z - 0.05 },
      });
    const posts = await compactPool(stage, 'lampenpfosten', POST, logic.pilots.length);
    for (const { seat } of logic.pilots)
      posts.acquire(seat).position.set(this.seatX(seat, logic), 0, DESK_Z);
    const lamps = { a: LAMP_A, b: LAMP_B, gezogen: DONE, falsch: WRONG } as const;
    for (const kind of ['a', 'b', 'gezogen', 'falsch'] as const)
      this.lamps.set(kind, await compactPool(stage, `lampe-${kind}`, lamps[kind], 4));
    this.handles = await compactPool(stage, 'hebel', HANDLE, 4);
    await this.addFigures(stage, { ringRadius: 0.6, badgeHeight: 1.95 });
  }

  private seatX(seat: number, { pilots }: LaunchLogic): number {
    return (seat - (pilots.length - 1) / 2) * SEAT;
  }

  protected input(slot: Slot, input: MinigameInput, logic: LaunchLogic) {
    return input.type === 'press' ? logic.press(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: LaunchLogic) {
    const who = logic.pilot(slot);
    if (who?.state === 'gezogen') return `+${String(who.points)} Punkte`;
    if (who?.state === 'falsch') return 'falscher Hebel!';
    return who?.state === 'spaet' ? 'zu spät!' : undefined;
  }

  protected onEvent(event: LaunchEvent, fx: Sdk.MinigameFx, logic: LaunchLogic): void {
    if ('who' in event) {
      const at = { x: this.seatX(event.who.seat, logic), y: 1.8, z: DESK_Z - 0.2 };
      if (event.type === 'pull') {
        fx.sound('pop', { pitch: 0.8 + event.who.points * 0.07 });
        fx.burst('sparkle', at, '#ffe14d');
      } else {
        fx.sound('buzz', { volume: 0.5 });
        fx.burst('smoke', at);
      }
      return;
    }
    switch (event.type) {
      case 'count': {
        fx.sound('tick', { pitch: 1.6 - event.left * 0.2 });
        return;
      }
      case 'ignite': {
        fx.sound(event.fizzled ? 'fall' : 'whoosh', { pitch: 0.7 });
        fx.burst('smoke', { x: 0, y: 0.6, z: ROCKET_Z });
        if (!event.fizzled) fx.shake(0.05 + event.thrust * 0.015);
        return;
      }
      case 'swap': {
        fx.sound('bump', { volume: 0.4 });
      }
    }
  }

  protected sync(dt: number, logic: LaunchLogic): void {
    const now = logic.clock.time;
    const left = (logic.zeroAt - now) / logic.beatS;
    const burnt = Math.min(1, Math.max(0, 1 - left / R.beats));
    const lit = logic.ignitedAt > logic.zeroAt - 0.01;
    if (this.fuse) this.fuse.scaling.x = Math.max(0.01, FUSE_X * (1 - burnt));
    this.spark?.setEnabled(left <= R.beats && left > -0.1 && !this.over);
    this.spark?.position.set(FUSE_X * (1 - burnt), FUSE_Y, ROCKET_Z - 0.1);
    this.spark?.scaling.setAll(1 + Math.sin(now * 40) * 0.2);
    const age = lit ? Math.min(1, (now - logic.ignitedAt) / 1.05) : 0;
    const jump = Math.sin(age * Math.PI) * (0.25 + logic.lastThrust * 0.42);
    const shiver = lit && logic.lastThrust === 0 ? Math.sin(now * 50) * 0.05 : 0;
    this.rocket?.position.set(shiver, 0.3 + jump, ROCKET_Z);
    this.flame?.setEnabled(jump > 0.3);
    this.flame?.position.set(0, 0.5 + jump, ROCKET_Z);
    for (const pool of this.lamps.values()) pool.recycle();
    this.handles?.recycle();
    for (const who of logic.pilots) this.syncPilot(who, logic, dt);
    for (const pool of this.lamps.values()) pool.sweep();
    this.handles?.sweep();
  }

  private syncPilot(who: Pilot, logic: LaunchLogic, dt: number): void {
    const x = this.seatX(who.seat, logic);
    const pulled = who.state === 'gezogen';
    const stunned = who.state === 'falsch' || who.state === 'spaet';
    this.pose(who.slot, { x: x + 0.1, z: STAND_Z, heading: 0 }, { stunned, moving: false }, dt);
    const handle = this.handles?.acquire(who.seat);
    handle?.position.set(x + 0.75, 1.04, DESK_Z - 0.1);
    handle?.rotation.set(pulled ? -0.9 : 0.5, 0, 0);
    if (this.over || (who.state === 'wartet' && logic.count === null)) return;
    const kind = who.state === 'wartet' ? who.lever : pulled ? 'gezogen' : 'falsch';
    const lamp = this.lamps.get(kind)?.acquire(who.seat);
    lamp?.position.set(x, 2.75, DESK_Z);
    lamp?.scaling.setAll(who.state === 'wartet' && !logic.open ? 0.8 : 1.1);
  }
}

export const raketenstart: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Raketenstart(),
};
