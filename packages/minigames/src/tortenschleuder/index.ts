/**
 * Tortenschleuder (MG-020) – Ansicht: Manege im Spielzimmer. In der Mitte dreht sich der
 * Clown-Roboter zu seinem Ziel, ringsum stehen alle auf eigenen Podesten mit Topfdeckel. Lampen
 * zeigen, was der Deckel noch aushält, ein Pfeil, wohin Abpraller fliegen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, polar } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { TortenBot } from './bot.ts';
import { TORTENSCHLEUDER_INFO as INFO } from './info.ts';
import { TORTEN_RULES as R, TortenLogic, type Guest, type TortenEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'rund', radius: R.ring + 1.7 });
const CREAM = '#fff4e2';
const PINK = '#ff7fb0';
const RED = '#e0233d';
const STAND = 0.4;
const LACK = { finish: 'lack', detail: 24 } as const;

/** Manegenboden mit Strahlen und Sternen. */
const RING: readonly PropPart[] = [
  ['cyl', [R.ring * 2 + 3.4, R.ring * 2 + 3.4, 0.05], '#ffe2a8', [0, 0.02, 0], { detail: 48 }],
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    const angle = (n / 8) * Math.PI * 2 + Math.PI / 8;
    const { x, z } = polar(angle, 3.3);
    const rot = [0, -angle];
    return ['box', [4.4, 0.02, 0.5], n % 2 ? '#ff9f7a' : '#7cc7f0', [x, 0.05, z], { rot }];
  }),
  ['cyl', [3, 3.3, 0.34], RED, [0, 0.17, 0], LACK],
  ['ring', [3.1, 0.16], '#ffd43b', [0, 0.34, 0], LACK],
];
/** Clown-Roboter, wirft nach +Z: Rumpf, Kopf, rote Nase, Haare, Wurfarm. */
const CLOWN: readonly PropPart[] = [
  ['cyl', [1.1, 1.5, 1.2], '#4dabf7', [0, 0.6, 0], LACK],
  ['ball', [0.24], '#ffd43b', [0, 0.85, 0.62], LACK],
  ['ball', [0.24], '#ffd43b', [0, 0.45, 0.7], LACK],
  ['ring', [1, 0.24], '#ffffff', [0, 1.24, 0], LACK],
  ['ball', [1.15, 1.05, 1.05], '#ffe8d6', [0, 1.75, 0], LACK],
  ['ball', [0.32], RED, [0, 1.72, 0.54], { ...LACK, emissive: 0.4 }],
  ['ball', [0.18, 0.28, 0.1], '#1d1410', [-0.24, 1.95, 0.45], { detail: 8 }],
  ['ball', [0.18, 0.28, 0.1], '#1d1410', [0.24, 1.95, 0.45], { detail: 8 }],
  ['ball', [0.56], '#ff8a1f', [-0.6, 1.95, -0.05], { finish: 'matt', detail: 10 }],
  ['ball', [0.56], '#ff8a1f', [0.6, 1.95, -0.05], { finish: 'matt', detail: 10 }],
  ['cyl', [0, 0.6, 0.8], '#7c6cf0', [0, 2.6, 0], LACK],
  ['ball', [0.2], '#ffd43b', [0, 3.02, 0], LACK],
];
const ARM: readonly PropPart[] = [
  ['box', [0.24, 0.24, 1.2], '#9fb3c8', [0, 0, 0.5], { finish: 'metall' }],
  ['cyl', [0.8, 0.5, 0.14], '#ffffff', [0, 0.14, 1.05], LACK],
];
const PIE: readonly PropPart[] = [
  ['cyl', [0.82, 0.62, 0.22], '#d99a4e', [0, 0, 0], { finish: 'matt', detail: 18 }],
  ['ball', [0.78, 0.44, 0.78], CREAM, [0, 0.14, 0], { finish: 'matt', detail: 14 }],
  ['ball', [0.24], RED, [0, 0.4, 0], LACK],
];
/** Schatten am Boden: So liest man, bei wem die Torte landet. */
const SHADE: readonly PropPart[] = [
  ['disc', [0.8], '#4a2a12', [0, 0.08, 0], { alpha: 0.45, detail: 20 }],
];
const PODIUM: readonly PropPart[] = [
  ['cyl', [1.9, 2.1, STAND], '#ffffff', [0, STAND / 2, 0], LACK],
  ['ring', [1.9, 0.14], SLOT_COLOR, [0, STAND, 0], { ...LACK, emissive: 0.2 }],
];
/** Topfdeckel, Oberseite nach +Z. */
const LID: readonly PropPart[] = [
  ['cyl', [1.3, 1.5, 0.12], '#c9d2de', [], { finish: 'metall', detail: 28, rot: [Math.PI / 2] }],
  ['ring', [1.46, 0.12], SLOT_COLOR, [], { detail: 28, rot: [Math.PI / 2] }],
  ['ball', [0.3], '#30384a', [0, 0, 0.16], LACK],
];
const LAMP: readonly PropPart[] = [['ball', [0.24], '#7dff9a', [], { emissive: 0.9, detail: 8 }]];
/** Zielpfeil flach am Boden, zeigt nach +Z. */
const ARROW: readonly PropPart[] = [
  ['box', [0.16, 0.04, 0.7], SLOT_COLOR, [0, 0, 0], { emissive: 0.4 }],
  [
    'cyl',
    [0.56, 0.56, 0.05],
    SLOT_COLOR,
    [0, 0, 0.48],
    { emissive: 0.4, detail: 3, rot: [0, -Math.PI / 2] },
  ],
];
const SPLAT: readonly PropPart[] = [
  ['ball', [0.95, 0.85, 0.4], CREAM, [0, 0, 0], { finish: 'matt', detail: 12 }],
  ['ball', [0.4, 0.4, 0.3], CREAM, [-0.4, -0.3, 0], { finish: 'matt', detail: 8 }],
  ['ball', [0.34, 0.5, 0.3], PINK, [0.35, -0.25, 0.06], { finish: 'matt', detail: 8 }],
];

interface Station {
  readonly lid: TransformNode;
  readonly lamps: readonly TransformNode[];
  readonly arrow: TransformNode;
  readonly splat: TransformNode;
}

class Tortenschleuder extends KitMinigame<TortenLogic, TortenEvent> {
  private robot: Record<'body' | 'arm' | 'pie', TransformNode> | null = null;
  private pools: Record<'pie' | 'shade', NodePool<TransformNode>> | null = null;
  private readonly stations = new Map<Slot, Station>();
  private turn = 0;
  private thrownAt = -9;

  constructor() {
    super(INFO, 'torten', TortenLogic, TortenBot);
  }

  protected async build(stage: MinigameStage, logic: TortenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ARENA, {
      position: { x: 0, y: 10.2, z: -11 },
      target: { x: 0, y: 0.7, z: -0.1 },
    });
    await buildArena(stage, ARENA, { ort: 'spielzimmer', kulisse: true });
    buildParts(stage, stage.node('manege'), RING, 'manege', 0);
    await stage.pace();
    this.robot = {
      body: buildProp(stage, 'clownroboter', CLOWN, 0, { y: 0.34 }),
      arm: buildProp(stage, 'wurfarm', ARM, 0),
      pie: buildProp(stage, 'torte', PIE, 'geladen', { hidden: true }),
    };
    this.pools = {
      pie: await propPool(stage, 'torte', PIE, 8),
      shade: await propPool(stage, 'tortenschatten', SHADE, 8),
    };
    for (const player of ctx.players) {
      const who = logic.guest(player.slot);
      if (!who) continue;
      const { slot, color: slotColor } = player;
      const { x, z } = who;
      buildProp(stage, 'podest', PODIUM, slot, { x, z, slotColor });
      this.stations.set(slot, {
        lid: buildProp(stage, 'topfdeckel', LID, slot, { slotColor }),
        lamps: Array.from({ length: R.lidHolds }, (_, n) =>
          buildProp(stage, 'deckellampe', LAMP, `${slot}-${n}`),
        ),
        arrow: buildProp(stage, 'zielpfeil', ARROW, slot, { slotColor }),
        splat: buildProp(stage, 'tortenklecks', SPLAT, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 2.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: TortenLogic): TortenEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    if (input.type === 'release' && input.button === 'a') logic.lower(slot);
    if (input.type === 'press' && input.button === 'a') return logic.lift(slot);
    return null;
  }

  protected override status(slot: Slot, logic: TortenLogic) {
    const who = logic.guest(slot);
    if (!who) return undefined;
    if (logic.clock.time < who.stunUntil) return 'Sahne im Auge';
    return who.lid <= 0 ? 'Deckel hin!' : `Deckel ${who.lid}/${R.lidHolds}`;
  }

  protected override banner(logic: TortenLogic) {
    return logic.clock.finale ? 'Tortenhagel!' : undefined;
  }

  protected onEvent(event: TortenEvent, fx: Sdk.MinigameFx, logic: TortenLogic): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'aim': {
        fx.sound('tick', { volume: 0.5 });
        return;
      }
      case 'lift': {
        fx.sound('tick', { volume: 0.25, pitch: 1.6 });
        return;
      }
      case 'throw': {
        if (event.cake.by === null) this.thrownAt = logic.clock.time;
        fx.sound('whoosh', { volume: 0.4 });
        return;
      }
      case 'block': {
        const at = this.lidAt(event.who, true);
        fx.sound(event.perfect ? 'score' : 'bump', { pitch: event.perfect ? 1.3 : 1.1 });
        fx.burst(event.perfect ? 'sparkle' : 'impact', at);
        return;
      }
      case 'broken': {
        fx.sound('lose', { volume: 0.7 });
        fx.burst('dust', this.lidAt(event.who, true));
        return;
      }
      case 'face': {
        const { x, z } = event.who;
        fx.sound('splash');
        fx.burst('splash', { x, y: STAND + 1.3, z }, CREAM);
        fx.shake(0.2);
      }
    }
  }

  /** Deckel vor dem Gesicht (oben) oder an der Seite (unten). */
  private lidAt(who: Guest, up: boolean): { x: number; y: number; z: number } {
    const toward = up ? 0.85 : 0.35;
    const side = up ? 0 : 0.75;
    const [sin, cos] = [Math.sin(who.heading), Math.cos(who.heading)];
    return {
      x: who.x + sin * toward + cos * side,
      y: STAND + (up ? 1.15 : 0.5),
      z: who.z + cos * toward - sin * side,
    };
  }

  protected sync(dt: number, logic: TortenLogic): void {
    const now = logic.clock.time;
    this.syncRobot(logic, now, dt);
    const { pools } = this;
    if (pools) for (const pool of Object.values(pools)) pool.releaseAll();
    for (const cake of this.over ? [] : logic.cakes) {
      const p = Math.min(1, (now - cake.thrownAt) / (cake.landsAt - cake.thrownAt));
      const x = cake.from.x + (cake.to.x - cake.from.x) * p;
      const z = cake.from.z + (cake.to.z - cake.from.z) * p;
      const node = pools?.pie.acquire(cake.id);
      node?.position.set(x, 1.7 + Math.sin(p * Math.PI) * 1.9, z);
      node?.rotation.set(p * Math.PI * 2, Math.atan2(cake.to.x - x, cake.to.z - z), 0);
      pools?.shade.acquire(cake.id).position.set(x, 0, z);
    }
    for (const who of logic.guests) this.syncGuest(who, logic, now, dt);
  }

  private syncRobot({ target, throwAt, clock }: TortenLogic, now: number, dt: number): void {
    const { robot } = this;
    if (!robot) return;
    if (target) {
      const goal = Math.atan2(target.x, target.z);
      const gap = Math.atan2(Math.sin(goal - this.turn), Math.cos(goal - this.turn));
      this.turn += gap * Math.min(1, dt * 11);
    }
    robot.body.rotation.y = robot.arm.rotation.y = this.turn;
    // Arm holt vor dem Wurf aus und schnellt danach nach vorn.
    const left = target ? Math.max(0, throwAt - clock.time) : 1;
    const flung = Math.max(0, 1 - (now - this.thrownAt) / 0.3);
    const swing = -0.5 - Math.max(0, 0.6 - left) * 1.4 + flung * 1.5;
    robot.arm.rotation.x = swing;
    const side = { x: Math.cos(this.turn) * 0.85, z: -Math.sin(this.turn) * 0.85 };
    robot.arm.position.set(side.x, 1.35, side.z);
    robot.pie.setEnabled(target !== null && !this.over);
    const reach = Math.cos(swing) * 1.05;
    const at = { x: Math.sin(this.turn) * reach, z: Math.cos(this.turn) * reach };
    robot.pie.position.set(side.x + at.x, 1.6 - Math.sin(swing) * 1.05, side.z + at.z);
  }

  private syncGuest(who: Guest, logic: TortenLogic, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    const station = this.stations.get(who.slot);
    const messy = now < who.stunUntil && !this.over;
    figure?.place(who.x, who.z, who.heading, STAND);
    figure?.show({ stunned: messy, moving: false }, dt, this.over);
    if (!station) return;
    const up = logic.isUp(who) && !this.over;
    const { lid, lamps, arrow, splat } = station;
    const at = this.lidAt(who, up);
    lid.setEnabled(who.lid > 0);
    lid.position.set(at.x, at.y, at.z);
    lid.rotation.set(up ? 0 : 0.5, who.heading, 0);
    const right = { x: Math.cos(who.heading), z: -Math.sin(who.heading) };
    for (const [n, lamp] of lamps.entries()) {
      const off = (n - (R.lidHolds - 1) / 2) * 0.36;
      lamp.setEnabled(n < who.lid);
      lamp.position.set(who.x + right.x * off, STAND + 2.05, who.z + right.z * off);
    }
    const goal = logic.aimOf(who);
    const angle = Math.atan2(goal.x - who.x, goal.z - who.z);
    arrow.position.set(who.x + Math.sin(angle) * 1.6, 0.12, who.z + Math.cos(angle) * 1.6);
    arrow.rotation.y = angle;
    arrow.setEnabled(!this.over);
    splat.setEnabled(messy);
    const face = { x: Math.sin(who.heading) * 0.42, z: Math.cos(who.heading) * 0.42 };
    splat.position.set(who.x + face.x, STAND + 1.2, who.z + face.z);
    splat.rotation.y = who.heading;
  }
}

export const tortenschleuder: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Tortenschleuder(),
};
