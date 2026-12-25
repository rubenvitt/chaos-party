/**
 * Hamsterkugeln (MG-139) – Physik und Ansicht: durchsichtige Kugeln (Havok) in einem runden Käfig
 * mit Podest und zwei Rampen. Die Figur steht aufrecht in ihrer Kugel, die Reifen drehen sich mit.
 * Regeln in `logic.ts`.
 */
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js';
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody.js';
import { PhysicsShapeBox, PhysicsShapeSphere } from '@babylonjs/core/Physics/v2/physicsShape.js';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameBotOptions, MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { createHamsterBot, hamsterView } from './bot.ts';
import { HAMSTERKUGELN_INFO as INFO } from './info.ts';
import {
  CAGE,
  HAMSTER_RULES as R,
  HamsterLogic,
  startPlace,
  type Ball,
  type HamsterEvent,
} from './logic.ts';

const { half, height, ramp } = R.podium;
const SLOPE = Math.atan2(height, ramp);
const RAMP_LENGTH = Math.hypot(height, ramp);
const SLAB = 0.24;
const WALLS = 20;
const SMALL = 0.62;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
const D = R.radius * 2;

const HOOP = { ...LACK, detail: 26 } as const;
const SHELL: readonly PropPart[] = [
  ['ball', [D], SLOT_COLOR, [0, 0, 0], { finish: 'glanz', alpha: 0.24, detail: 20 }],
  ['ring', [D - 0.02, 0.1], SLOT_COLOR, [0, 0, 0], { ...HOOP, rot: [0, 0, Math.PI / 2] }],
  ['ring', [D - 0.02, 0.06], '#ffffff', [0, 0, 0], HOOP],
];
/** Mitte der Rampenplatte, damit ihre Oberseite Boden und Podest genau verbindet. */
const RAMP_AT = {
  x: half + ramp / 2 - (Math.sin(SLOPE) * SLAB) / 2,
  y: height / 2 - (Math.cos(SLOPE) * SLAB) / 2,
};
const PODIUM: readonly PropPart[] = [
  ['box', [half * 2, height, half * 2], '#c98b4f', [0, height / 2, 0], MATT],
  ['box', [half * 2 - 0.2, 0.04, half * 2 - 0.2], '#ffd43b', [0, height, 0], LACK],
  ...[-1, 1].flatMap((side): PropPart[] => [
    [
      'box',
      [RAMP_LENGTH, SLAB, half * 2],
      '#e0a868',
      [side * RAMP_AT.x, RAMP_AT.y, 0],
      { ...MATT, rot: [0, 0, -side * SLOPE] },
    ],
    ...[0.25, 0.5, 0.75].map((share): PropPart => {
      const at = [side * (half + ramp * share), height * (1 - share) + 0.02, 0];
      return ['box', [0.08, 0.05, half * 1.8], '#8a5a3c', at, MATT];
    }),
  ]),
];
const GRAIN: readonly PropPart[] = [
  ['ball', [0.36, 0.3, 0.52], '#f2b84b', [0, 0.18, 0], LACK],
  ['ball', [0.2, 0.2, 0.24], '#fff3d6', [0, 0.26, 0.14], MATT],
];
const NUT: readonly PropPart[] = [
  ['ball', [0.7, 0.66, 0.7], '#ffd43b', [0, 0.36, 0], { ...LACK, emissive: 0.45 }],
  ['cyl', [0.3, 0.42, 0.12], '#c97b16', [0, 0.62, 0], LACK],
  ['cyl', [0.08, 0.1, 0.18], '#8a5a3c', [0, 0.76, 0], MATT],
];
const BAR: readonly PropPart[] = [
  ['cyl', [0.12, 0.12, 1.5], '#dfe6ee', [0, 0.75, 0], LACK],
  ['ball', [0.24], '#ff6b6b', [0, 1.52, 0], LACK],
];

const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const speed = new Vector3();

export class Hamsterkugeln extends KitMinigame<HamsterLogic, HamsterEvent> {
  private readonly bodies = new Map<Slot, { node: TransformNode; body: PhysicsBody }>();
  private grains: NodePool<TransformNode> | null = null;
  private nut: TransformNode | null = null;

  constructor() {
    super(INFO, 'hamster', HamsterLogic);
  }

  protected override bot(options: MinigameBotOptions, observe: () => HamsterLogic | null) {
    return createHamsterBot(options, observe);
  }

  /** Sichtbare Lage für die Fairness-Prüfung. */
  view() {
    return this.running && this.logic ? hamsterView(this.logic) : null;
  }

  protected async build(stage: MinigameStage, logic: HamsterLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', CAGE, {
      position: { x: 0, y: 14.5, z: -9.5 },
      target: { x: 0, y: 0, z: -0.7 },
    });
    await buildArena(stage, CAGE, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'podest', PODIUM, 0);
    // Gitter nur hinten: Vorn stünde es im Bild.
    for (let n = 0; n < 9; n++) {
      const angle = (0.1 + (n / 8) * 0.8) * Math.PI;
      const r = R.arena + 0.3;
      buildProp(stage, 'gitter', BAR, n, { x: Math.cos(angle) * r, z: Math.sin(angle) * r });
    }
    this.buildCage(stage);
    this.nut = buildProp(stage, 'goldnuss', NUT, 0, { y: height, hidden: true });
    this.grains = await propPool(stage, 'korn', GRAIN, logic.grains.length + 4);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const ball = logic.ball(slot);
      const { x = 0, z = 0 } = ball ?? {};
      const node = buildProp(stage, 'hamsterkugel', SHELL, slot, { x, y: R.radius, z, slotColor });
      const body = new PhysicsBody(node, PhysicsMotionType.DYNAMIC, false, stage.scene);
      const shape = new PhysicsShapeSphere(v3(), R.radius, stage.scene);
      shape.material = { friction: 0.8, restitution: 0.6 };
      body.shape = stage.track(shape);
      body.setMassProperties({ mass: 1 });
      body.setLinearDamping(0.12);
      body.setAngularDamping(0.25);
      this.bodies.set(slot, { node, body: stage.track(body) });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.75 });
      figure.root.scaling.scaleInPlace(SMALL);
      this.figures.set(slot, figure);
    }
  }

  /** Boden, Wand, Podest und Rampen als feste Körper (die Wand ist höher als sie aussieht). */
  private buildCage(stage: MinigameStage): void {
    const solid = (name: string, at: Vector3, size: Vector3, turn = v3()) => {
      const node = stage.node(name);
      node.position.copyFrom(at);
      const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, stage.scene);
      const rotation = Quaternion.FromEulerAngles(turn.x, turn.y, turn.z);
      const shape = new PhysicsShapeBox(v3(), rotation, size, stage.scene);
      shape.material = { friction: 0.8, restitution: 0.4 };
      stage.track(body).shape = stage.track(shape);
    };
    solid('grund', v3(0, -0.5), v3(16, 1, 16));
    solid('podestkoerper', v3(0, height / 2), v3(half * 2, height, half * 2));
    for (const side of [-1, 1]) {
      const at = v3(side * RAMP_AT.x, RAMP_AT.y);
      solid('rampe', at, v3(RAMP_LENGTH, SLAB, half * 2), v3(0, 0, -side * SLOPE));
    }
    for (let n = 0; n < WALLS; n++) {
      const angle = (n / WALLS) * Math.PI * 2;
      const r = R.arena + 0.25;
      const at = v3(Math.cos(angle) * r, 3, Math.sin(angle) * r);
      solid('wand', at, v3(0.5, 8, 2.3), v3(0, -angle));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: HamsterLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: HamsterLogic) {
    const ball = logic.ball(slot);
    return ball && logic.dizzy(ball) ? 'schwindelig' : undefined;
  }

  override update(dt: number): void {
    const { logic } = this;
    for (const ball of logic?.balls ?? []) this.read(ball);
    super.update(dt);
    if (!logic || !this.running) return;
    for (const ball of logic.balls) {
      const push = logic.thrust(ball, dt);
      const held = this.bodies.get(ball.slot);
      held?.body.applyImpulse(v3(push.x, 0, push.z), held.node.position);
    }
  }

  /** Lage und Tempo aus Havok übernehmen; wer doch einmal hinausfliegt, kommt zurück. */
  private read(ball: Ball): void {
    const held = this.bodies.get(ball.slot);
    if (!held) return;
    const { body, node } = held;
    body.disablePreStep = true;
    if (node.position.y < -0.5 || Math.hypot(node.position.x, node.position.z) > R.arena + 1) {
      const { x, z } = startPlace(ball.slot - 1);
      node.position.set(x, R.radius + 1, z);
      body.disablePreStep = false;
      body.setLinearVelocity(v3());
    }
    body.getLinearVelocityToRef(speed);
    const { x, y, z } = node.position;
    Object.assign(ball, { x, y, z, vx: speed.x, vz: speed.z });
  }

  protected onEvent(event: HamsterEvent, fx: Sdk.MinigameFx): void {
    const { x, z } = event.at;
    if (event.type === 'crash') {
      const { crash } = R;
      const held = this.bodies.get(event.loser);
      const kick = v3(event.dir.x * crash.kick, crash.lift, event.dir.z * crash.kick);
      held?.body.applyImpulse(kick, held.node.position);
      fx.sound('bump');
      fx.burst('impact', { x, y: R.radius, z });
      fx.shake(0.2);
    } else if (event.type === 'grain') {
      fx.sound('pop', { volume: 0.5 });
      fx.burst('sparkle', { x, y: 0.4, z });
    } else {
      fx.sound('score');
      fx.burst('stars', { x, y: height + 0.6, z });
    }
  }

  protected sync(dt: number, logic: HamsterLogic): void {
    const now = logic.clock.time;
    this.nut?.setEnabled(logic.nut);
    if (this.nut) this.nut.rotation.y = now * 1.6;
    this.grains?.recycle();
    for (const { from, id, x, z } of logic.grains) {
      if (now < from) continue;
      const node = this.grains?.acquire(id);
      node?.position.set(x, 0, z);
      if (node) node.rotation.y = id * 1.3;
    }
    this.grains?.sweep();
    for (const ball of logic.balls) {
      const { slot, stick, vx, vz, x, y, z } = ball;
      const moving = Math.hypot(vx, vz) > 0.5;
      const figure = this.figures.get(slot);
      const steers = Math.hypot(stick.x, stick.y) > 0.15;
      const old = figure?.root.rotation.y ?? 0;
      const heading = steers ? Math.atan2(stick.x, stick.y) : moving ? Math.atan2(vx, vz) : old;
      figure?.place(x, z, heading, y - R.radius + 0.1);
      figure?.show({ stunned: logic.dizzy(ball), moving: moving || steers }, dt, this.over);
    }
  }
}

export const hamsterkugeln: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Hamsterkugeln(),
};
