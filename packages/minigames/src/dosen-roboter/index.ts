/**
 * Dosen-Roboter (MG-061) – Ansicht: Wurfbude mit drei Brettern. Die Roboter-Dosen gucken, zittern
 * unter einem Zielkreuz und huschen mit Ausrufezeichen davon. Geworfen wird von unten.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, flightShare, throwArc } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildCrosshair,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { DosenBot } from './bot.ts';
import { DOSEN_ROBOTER_INFO as INFO } from './info.ts';
import { DOSEN_RULES as R, DosenLogic, type DosenEvent, type Robot } from './logic.ts';

const FLOOR = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 3 });
/** Die Wand beginnt in der Welt so hoch und steht so weit hinten. */
const LIFT = 1.5;
const WALL_Z = 1.2;
const LINE_Z = -2.6;
const MATT = { finish: 'matt' } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const STEEL = { finish: 'metall', detail: 18 } as const;
/** Farben der Dosen je Brett: Kupfer, Silber, Gold. */
const TINS = ['#d98a5b', '#c9d3de', '#ffcf33'] as const;

const STALL: readonly PropPart[] = [
  ['box', [13.6, 7.4, 0.3], '#7a4fa3', [0, 5, WALL_Z + 0.9], MATT],
  ['box', [14.2, 0.9, 1.5], '#ff6b6b', [0, 8.9, WALL_Z + 0.3], LACK],
  ['box', [14.2, 0.25, 1.6], '#ffffff', [0, 8.4, WALL_Z + 0.25], LACK],
  ...R.shelves.map((y): PropPart => [
    'box',
    [13.4, 0.22, 1.3],
    '#a8693c',
    [0, y + LIFT - 0.72, WALL_Z],
    MATT,
  ]),
];
const tin = (color: string): readonly PropPart[] => [
  ['cyl', [0.92, 0.92, 1.02], color, [0, 0, 0], STEEL],
  ['ring', [0.92, 0.1], '#ffffff', [0, 0.5, 0], STEEL],
  ['ring', [0.92, 0.1], '#ffffff', [0, -0.46, 0], STEEL],
  ['ball', [0.34], '#ffffff', [-0.2, 0.18, -0.4], { ...LACK, emissive: 0.3 }],
  ['ball', [0.34], '#ffffff', [0.2, 0.18, -0.4], { ...LACK, emissive: 0.3 }],
  ['ball', [0.16], '#2b2426', [-0.18, 0.18, -0.55], LACK],
  ['ball', [0.16], '#2b2426', [0.18, 0.18, -0.55], LACK],
  ['cyl', [0.05, 0.05, 0.34], '#5b6470', [0, 0.68, 0], MATT],
  ['ball', [0.16], '#ff5d5d', [0, 0.88, 0], { ...LACK, emissive: 0.5 }],
];
const ALARM: readonly PropPart[] = [
  ['cyl', [0.2, 0.12, 0.5], '#ff3b3b', [0, 0.35, 0], { ...LACK, emissive: 0.7 }],
  ['ball', [0.18], '#ff3b3b', [0, 0, 0], { ...LACK, emissive: 0.7 }],
];
const BALL: readonly PropPart[] = [
  ['ball', [0.42], '#ffffff', [0, 0, 0], LACK],
  ['ring', [0.42, 0.06], '#e0233d', [0, 0, 0], { ...LACK, rot: [0.6, 0, 0.4] }],
];

class DosenRoboter extends KitMinigame<DosenLogic, DosenEvent> {
  private readonly aims = new Map<Slot, TransformNode>();
  private robots: { body: TransformNode; alarm: TransformNode }[] = [];
  private balls: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'dosen', DosenLogic, DosenBot);
  }

  protected async build(stage: MinigameStage, logic: DosenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', FLOOR, {
      position: { x: 0, y: 6.4, z: -15.5 },
      target: { x: 0, y: 4.1, z: 0 },
    });
    await buildArena(stage, FLOOR, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'wurfbude', STALL, 0);
    for (const { id, shelf } of logic.robots) {
      await stage.pace();
      const body = buildProp(stage, 'dosenroboter', tin(TINS[shelf] ?? TINS[0]), id);
      const alarm = buildProp(stage, 'erschrocken', ALARM, id, { parent: body, y: 1.1 });
      this.robots.push({ body, alarm });
    }
    this.balls = await propPool(stage, 'wurfball', BALL, ctx.players.length * R.balls);
    for (const player of ctx.players) {
      this.aims.set(player.slot, buildCrosshair(stage, player));
      this.figures.set(player.slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: DosenLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.throwBall(slot) : null;
  }

  protected override status(slot: Slot, logic: DosenLogic) {
    const balls = logic.thrower(slot)?.balls ?? 0;
    return balls === 0 ? 'kein Ball' : '●'.repeat(balls);
  }

  protected onEvent(event: DosenEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'throw': {
        fx.sound('whoosh', { volume: 0.35, pitch: 1.3 });
        return;
      }
      case 'empty': {
        fx.sound('tick', { volume: 0.25, pitch: 0.6 });
        return;
      }
      case 'dash': {
        fx.sound('pop', { volume: 0.35, pitch: 1.7 });
        return;
      }
      case 'hit': {
        const { points, robot, slot } = event;
        const at = this.spot(robot);
        fx.sound('hit', { pitch: 0.9 + points * 0.2 });
        fx.sound('coin', { volume: 0.5, pitch: 0.8 + points * 0.2 });
        fx.burst(points === 3 ? 'confetti' : 'impact', at, this.figures.get(slot)?.player.color);
        return;
      }
      case 'miss': {
        const { x, y } = event.ball;
        fx.sound('bump', { volume: 0.4 });
        fx.burst('dust', { x, y: y + LIFT, z: WALL_Z + 0.6 });
        return;
      }
      case 'back':
    }
  }

  private spot({ shelf, x }: Robot) {
    return { x, y: (R.shelves[shelf] ?? 0) + LIFT, z: WALL_Z };
  }

  protected sync(dt: number, logic: DosenLogic): void {
    const now = logic.clock.time;
    for (const robot of logic.robots) this.syncRobot(robot, now, logic);
    const live = new Set<number>();
    for (const flight of logic.flights.list) {
      live.add(flight.id);
      const x = this.figures.get(flight.slot)?.root.position.x ?? 0;
      const to = { x: flight.x, y: flight.y + LIFT, z: WALL_Z };
      const at = throwArc({ x, y: 1.5, z: LINE_Z }, to, flightShare(flight, now), 0.7);
      this.balls?.acquire(flight.id).position.set(at.x, at.y, at.z);
    }
    this.balls?.retain(live);
    for (const [index, who] of logic.throwers.entries()) {
      const { slot, x, y } = who;
      this.aims.get(slot)?.position.set(x, y + LIFT, WALL_Z - 1.1);
      this.aims.get(slot)?.setEnabled(!this.over);
      const stand = ((index + 0.5) / logic.throwers.length - 0.5) * 12;
      const throwing = logic.flights.list.some((f) => f.slot === slot && now - f.thrownAt < 0.25);
      this.figures.get(slot)?.place(stand, LINE_Z, this.over ? Math.PI : 0);
      this.figures.get(slot)?.show({ stunned: false, dashing: throwing, moving: false }, dt);
    }
  }

  private syncRobot(robot: Robot, now: number, logic: DosenLogic): void {
    const nodes = this.robots[robot.id];
    if (!nodes) return;
    const { alarm, body } = nodes;
    const { x, y, z } = this.spot(robot);
    const fallen = robot.downUntil > 0 ? now - (robot.downUntil - R.fallS) : 0;
    const dashing = logic.isDashing(robot);
    // Getroffen: kippt nach hinten weg und ist dann verschwunden.
    body.setEnabled(fallen < 0.45);
    const worry = Math.min(1, robot.fear / robot.nerve);
    body.position.set(x + Math.sin(now * 45) * 0.05 * worry, y + fallen * 1.2, z + fallen * 0.8);
    body.rotation.x = fallen * 4;
    body.rotation.y = -robot.way * (dashing ? 0.9 : 0.35);
    body.rotation.z = Math.sin(now * (dashing ? 26 : 7) + robot.id) * (dashing ? 0.16 : 0.06);
    alarm.setEnabled((dashing || worry > 0.55) && fallen === 0 && !this.over);
  }
}

export const dosenRoboter: Sdk.MinigameModule = {
  info: INFO,
  create: () => new DosenRoboter(),
};
