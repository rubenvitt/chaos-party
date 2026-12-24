/**
 * Jonglier-Robo (MG-078) – Ansicht: vier Robos nebeneinander auf der Dachboden-Bühne. Unter jedem
 * Ball zieht sich an der richtigen Hand ein Ring zu; ist er so klein wie die Hand, landet der Ball.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { JonglierBot } from './bot.ts';
import { JONGLIER_ROBO_INFO as INFO } from './info.ts';
import {
  JONGLIER_RULES as R,
  JonglierLogic,
  type Flyer,
  type Hand,
  type JonglierEvent,
  type Juggler,
} from './logic.ts';

const STAGE = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 2.4 });
const LANE = 3.4;
/** Abstand der Hände von der Mitte, ihre Höhe, Luke. */
const REACH = 0.95;
const PALM = 1.35;
const HATCH = 6.4;
const LACK = { finish: 'lack', detail: 20 } as const;
const METAL = { finish: 'metall', detail: 18 } as const;

/** Podest mit Rückenteil und Luke, aus der die Bälle kommen. */
const ROBOT: readonly PropPart[] = [
  ['cyl', [2.5, 2.7, 0.3], SLOT_COLOR, [0, 0.15, 0.4], { ...LACK, detail: 32 }],
  ['box', [1.5, 1.3, 0.4], '#c9d3df', [0, 1.05, 1.15], METAL],
  ['cyl', [0.12, 0.12, 5], '#8b97a6', [0, 3.6, 1.2], METAL],
  ['cyl', [0.9, 0.55, 0.6], '#ff9f43', [0, HATCH - 0.3, 1.1], LACK],
];
/** Greifhand am Arm, Ursprung ist die Handfläche. */
const CLAW: readonly PropPart[] = [
  ['cyl', [0.78, 0.5, 0.2], SLOT_COLOR, [0, -0.1, 0], LACK],
  ['cyl', [0.6, 0.6, 0.05], '#ffffff', [0, 0.02, 0], LACK],
  ['cyl', [0.18, 0.18, 0.9], '#8b97a6', [0, -0.28, 0.42], { ...METAL, rot: [1.25] }],
];
const BALLS = ['#ff5a5f', '#38b6ff', '#ffd43b', '#5fd068'] as const;
const ball = (color: string): readonly PropPart[] => [
  ['ball', [0.56], color, [0, 0, 0], LACK],
  ['ball', [0.2, 0.575, 0.575], '#ffffff', [0, 0, 0], LACK],
];
const DUCK: readonly PropPart[] = [
  ['ball', [0.72, 0.5, 0.56], '#ffd21f', [0, 0, 0], LACK],
  ['ball', [0.44], '#ffd21f', [-0.2, 0.36, 0], LACK],
  ['cyl', [0.1, 0.24, 0.26], '#ff7a1f', [-0.48, 0.32, 0], { ...LACK, rot: [0, 0, 1.57] }],
  ['ball', [0.09], '#1d1410', [-0.3, 0.44, -0.18], LACK],
  ['ball', [0.2, 0.3, 0.3], '#ffb800', [0.38, 0.12, 0], LACK],
];
const RING: readonly PropPart[] = [
  ['ring', [0.82, 0.08], '#ffffff', [0, 0, 0], { emissive: 0.8, detail: 26 }],
];
const NO: readonly PropPart[] = [
  ['box', [0.75, 0.15, 0.08], '#ff3b30', [0, 0, 0], { emissive: 0.7, rot: [0, 0, 0.785] }],
  ['box', [0.75, 0.15, 0.08], '#ff3b30', [0, 0, 0], { emissive: 0.7, rot: [0, 0, -0.785] }],
];

interface Robot {
  readonly x: number;
  readonly claws: readonly [TransformNode, TransformNode];
  readonly blocked: readonly [TransformNode, TransformNode];
}

const HANDS = [0, 1] as const;
const handX = (hand: Hand) => (hand === 0 ? -REACH : REACH);

class JonglierRobo extends KitMinigame<JonglierLogic, JonglierEvent> {
  private readonly robots = new Map<Slot, Robot>();
  private balls: NodePool<TransformNode>[] = [];
  private ducks: NodePool<TransformNode> | null = null;
  private rings: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'jonglier', JonglierLogic, JonglierBot);
  }

  protected async build(stage: MinigameStage, _logic: JonglierLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', STAGE, {
      position: { x: 0, y: 4.2, z: -12.4 },
      target: { x: 0, y: 3, z: 0 },
    });
    await buildArena(stage, STAGE, { ort: 'dachboden', kulisse: true });
    const count = ctx.players.length;
    for (const color of BALLS) {
      this.balls.push(await propPool(stage, 'jonglierball', ball(color), count * 2));
    }
    this.ducks = await propPool(stage, 'gummiente', DUCK, count);
    this.rings = await propPool(stage, 'landering', RING, count * 5);
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'jonglierrobo', ROBOT, slot, { x, slotColor });
      const claw = (hand: Hand) =>
        buildProp(stage, 'greifhand', CLAW, `${String(slot)}${String(hand)}`, { slotColor });
      const no = (hand: Hand) =>
        buildProp(stage, 'handsperre', NO, `${String(slot)}${String(hand)}`, {
          x: x + handX(hand),
          y: PALM + 0.35,
          z: -0.5,
          hidden: true,
        });
      this.robots.set(slot, { x, claws: [claw(0), claw(1)], blocked: [no(0), no(1)] });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: JonglierLogic): JonglierEvent | null {
    return input.type === 'press' ? logic.grab(slot, input.button === 'a' ? 0 : 1) : null;
  }

  protected override status(slot: Slot, logic: JonglierLogic) {
    const me = logic.juggler(slot);
    if (!me) return undefined;
    const balls = me.flyers.filter(({ duck }) => !duck).length;
    if (me.flyers.length > balls) return 'Finger weg: Ente';
    return balls > 1 ? `${String(balls)} Bälle` : undefined;
  }

  protected override banner({ clock, wanted }: JonglierLogic) {
    const since = clock.time - (R.balls[wanted - 1]?.from ?? 0);
    return wanted > 1 && since < 1.6 ? `Jetzt sind es ${String(wanted)} Bälle!` : undefined;
  }

  protected onEvent(event: JonglierEvent, fx: Sdk.MinigameFx): void {
    const x = (this.robots.get(event.slot)?.x ?? 0) + handX(event.hand);
    const at = { x, y: PALM + 0.3, z: -0.3 };
    switch (event.type) {
      case 'catch': {
        fx.sound(event.perfect ? 'coin' : 'pop', { volume: 0.4, pitch: 0.8 + event.points * 0.1 });
        if (event.perfect) fx.burst('sparkle', at);
        return;
      }
      case 'empty': {
        fx.sound('buzz', { volume: 0.25 });
        return;
      }
      case 'drop': {
        fx.sound('bump', { volume: 0.5 });
        fx.burst('dust', { ...at, y: 0.3 });
        return;
      }
      case 'duck': {
        fx.sound('lose', { volume: 0.5 });
        fx.burst('stars', at);
        return;
      }
      case 'quack': {
        fx.sound('pop', { pitch: 1.9, volume: 0.5 });
        return;
      }
      case 'splat': {
        fx.sound('tick', { pitch: 1.8, volume: 0.5 });
      }
    }
  }

  protected sync(dt: number, logic: JonglierLogic): void {
    const live = {
      balls: BALLS.map(() => new Set<number>()),
      ducks: new Set<number>(),
      rings: new Set<number>(),
    };
    for (const me of logic.jugglers) this.syncOne(me, logic, live, dt);
    for (const [n, pool] of this.balls.entries()) pool.retain(live.balls[n] ?? new Set());
    this.ducks?.retain(live.ducks);
    this.rings?.retain(live.rings);
  }

  private syncOne(
    me: Juggler,
    logic: JonglierLogic,
    live: { balls: Set<number>[]; ducks: Set<number>; rings: Set<number> },
    dt: number,
  ): void {
    const robot = this.robots.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!robot || !figure) return;
    const now = logic.clock.time;
    const jammed = now < Math.min(...me.jamUntil) && !this.over;
    figure.place(robot.x, 0.55, Math.PI, 0.3);
    figure.show({ stunned: jammed, moving: false }, dt, this.over);
    for (const hand of HANDS) {
      const since = now - me.grabAt[hand];
      const lift = since < 0.22 ? Math.sin((since / 0.22) * Math.PI) * 0.35 : 0;
      const stuck = now < me.jamUntil[hand] && !this.over;
      robot.claws[hand].position.set(robot.x + handX(hand), PALM + lift - (stuck ? 0.25 : 0), -0.2);
      robot.blocked[hand].setEnabled(stuck);
    }
    for (const flyer of this.over ? [] : me.flyers) this.fly(flyer, robot.x, now, live);
  }

  private fly(
    flyer: Flyer,
    x: number,
    now: number,
    live: { balls: Set<number>[]; ducks: Set<number>; rings: Set<number> },
  ): void {
    const { duck, from, hand, id, landsAt, thrownAt } = flyer;
    const color = id % BALLS.length;
    if (duck) live.ducks.add(id);
    else live.balls[color]?.add(id);
    const node = duck ? this.ducks?.acquire(id) : this.balls[color]?.acquire(id);
    const flight = landsAt - thrownAt;
    const p = (now - thrownAt) / flight;
    const start = from === null ? 0 : handX(from);
    // Aus der Luke fällt es, von Hand zu Hand fliegt es im Bogen; daneben fällt es weiter.
    const high = from === null ? HATCH : PALM + 0.25;
    const apex = from === null ? 0 : 1.1 + flight * 1.5;
    const y = high + (PALM + 0.25 - high) * p * (from === null ? p : 1) + 4 * apex * p * (1 - p);
    node?.position.set(x + start + (handX(hand) - start) * Math.min(1.15, p), y, -0.2);
    if (node) node.rotation.z = duck ? Math.sin(now * 5) * 0.4 : now * 4;
    const left = landsAt - now;
    if (duck || left > 0.6 || left < -0.05) return;
    live.rings.add(id);
    const ring = this.rings?.acquire(id);
    ring?.position.set(x + handX(hand), PALM + 0.12, -0.2);
    ring?.scaling.setAll(1 + Math.max(0, left) * 1.2);
  }
}

export const jonglierRobo: Sdk.MinigameModule = {
  info: INFO,
  create: () => new JonglierRobo(),
};
