/**
 * Ampel-Raser (MG-043) – Ansicht: Verfolgerkamera hinter vier Rutscheautos auf dem Spielteppich.
 * Die Autos bleiben im Bild, Striche und Bauklötze ziehen vorbei, die Ampel fährt vorneweg.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type KitCamera,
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
import { AmpelBot } from './bot.ts';
import { AMPEL_RASER_INFO as INFO } from './info.ts';
import { AMPEL_RULES as R, AmpelLogic, type AmpelEvent, type Light, type Racer } from './logic.ts';

const LANE = 2.7;
const ROAD = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: LANE, length: 16 });
/** Ein Meter Strecke im Bild und wie weit vor und hinter der Bildmitte etwas zu sehen ist. */
const SCALE = 0.55;
const REACH = 8;
const AHEAD = 2;
const DASH_GAP = 2;
const DARK = '#2a2f45';
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;

const CARPET: readonly PropPart[] = [
  ['box', [10.9, 0.06, 16.4], '#7d8598', [0, 0.02, 0], { finish: 'stoff' }],
];
const DASH: readonly PropPart[] = [['box', [0.14, 0.03, 0.9], '#ffffff', [0, 0.07, 0], MATT]];
const BLOCK: readonly PropPart[] = [
  ['box', [0.62], '#e8574d', [0, 0.31, 0], LACK],
  ['box', [0.52], '#ffd43b', [0.05, 0.88, 0], { ...LACK, rot: [0, 0.5, 0] }],
];
const wheel = (x: number, z: number): PropPart => {
  return ['cyl', [0.42, 0.42, 0.2], DARK, [x, 0.21, z], { ...LACK, rot: [0, 0, Math.PI / 2] }];
};
const CAR: readonly PropPart[] = [
  ['box', [0.95, 0.42, 1.8], SLOT_COLOR, [0, 0.42, 0], LACK],
  ['ball', [0.95, 0.6, 0.8], SLOT_COLOR, [0, 0.46, 0.85], LACK],
  ['ring', [0.5, 0.09], DARK, [0, 0.86, 0.55], { ...LACK, rot: [0.7, 0, 0] }],
  ['ball', [0.2], '#fff6c8', [-0.27, 0.55, 1.2], { ...LACK, emissive: 0.5 }],
  ['ball', [0.2], '#fff6c8', [0.27, 0.55, 1.2], { ...LACK, emissive: 0.5 }],
  ...[-1, 1].flatMap((side) => [wheel(side * 0.52, 0.62), wheel(side * 0.52, -0.62)]),
];
const FLAME: readonly PropPart[] = [
  ['cyl', [0.4, 0.05, 0.9], '#ff8a1f', [], { ...LACK, emissive: 0.8, rot: [Math.PI / 2, 0, 0] }],
];
const LIGHTS: readonly (readonly [Light, string, number])[] = [
  ['red', '#ff3b30', 1],
  ['yellow', '#ffd21f', 0],
  ['green', '#3ddc5a', -1],
];
/** Gehäuse quer über der Bahn, damit man die Ampel auch von hinten im Feld sieht. */
const SIGNAL: readonly PropPart[] = [
  ['box', [1.5, 3.9, 0.5], DARK, [0, 0, 0], LACK],
  ['box', [0.3, 1, 0.3], '#8a93a6', [0, -2.4, 0.1], { finish: 'metall' }],
  ...LIGHTS.map(([, , row]): PropPart => {
    return [
      'cyl',
      [1.08, 1.08, 0.1],
      '#555c72',
      [0, row * 1.2, -0.27],
      { rot: [Math.PI / 2, 0, 0] },
    ];
  }),
];
const lamp = (color: string): readonly PropPart[] => [
  ['ball', [1.16, 1.16, 0.44], color, [], { ...LACK, emissive: 1 }],
];
const GOAL: readonly PropPart[] = [
  ['box', [11.2, 0.7, 0.16], '#ffffff', [0, 3.2, 0], LACK],
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    return ['box', [0.7, 0.35, 0.18], DARK, [(n - 3.5) * 1.4, 3.2 + (n % 2 ? 0.17 : -0.17), 0]];
  }),
  ['cyl', [0.2, 0.24, 3.3], '#e0233d', [-5.5, 1.6, 0], LACK],
  ['cyl', [0.2, 0.24, 3.3], '#e0233d', [5.5, 1.6, 0], LACK],
];
const BANNER: Record<Light, string | undefined> = {
  green: undefined,
  yellow: 'Gelb: Turbo!',
  red: 'Rot: Stehen bleiben!',
};

class AmpelRaser extends KitMinigame<AmpelLogic, AmpelEvent> {
  private view: KitCamera | null = null;
  private pools: Record<'dash' | 'block', NodePool<TransformNode>> | null = null;
  private goal: TransformNode | null = null;
  private readonly lamps = new Map<Light, TransformNode>();
  private readonly cars = new Map<Slot, { car: TransformNode; flame: TransformNode }>();
  /** Meter auf der Strecke, die in der Bildmitte liegen. */
  private anchor = 0;

  constructor() {
    super(INFO, 'ampel', AmpelLogic, AmpelBot);
  }

  protected async build(stage: MinigameStage, _logic: AmpelLogic, ctx: Sdk.MinigameContext) {
    this.view = createCamera(stage, 'verfolger', ROAD, { zoom: 0.98, targetY: 1.4 });
    await buildArena(stage, ROAD, { ort: 'spielzimmer', kulisse: true });
    buildParts(stage, stage.node('teppich'), CARPET, 'teppich', 0);
    await stage.pace();
    this.goal = buildProp(stage, 'zielbogen', GOAL, 0, { hidden: true });
    const signal = buildProp(stage, 'ampel', SIGNAL, 0, { y: 2.9, z: 7.4 });
    for (const [light, color, row] of LIGHTS) {
      const at = { y: row * 1.2, z: -0.3, parent: signal, hidden: true };
      this.lamps.set(light, buildProp(stage, 'ampellicht', lamp(color), light, at));
    }
    this.pools = {
      dash: await propPool(stage, 'fahrbahnstrich', DASH, 27),
      block: await propPool(stage, 'bauklotz', BLOCK, 6),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const car = buildProp(stage, 'rutscheauto', CAR, slot, { slotColor });
      const behind = { parent: car, y: 0.45, z: -1.3, hidden: true };
      this.cars.set(slot, { car, flame: buildProp(stage, 'turbo', FLAME, slot, behind) });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: AmpelLogic): AmpelEvent | null {
    if (input.type === 'press' && input.button === 'a') return logic.gas(slot, true);
    return input.type === 'release' && input.button === 'a' ? logic.gas(slot, false) : null;
  }

  protected override status(slot: Slot, logic: AmpelLogic) {
    const racer = logic.racer(slot);
    if (!racer) return undefined;
    if (logic.clock.time < racer.stunUntil) return 'geblitzt!';
    return racer.speed > R.speed.green * 1.15 ? 'Turbo!' : undefined;
  }

  protected override banner(logic: AmpelLogic) {
    return BANNER[logic.light];
  }

  protected onEvent(event: AmpelEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'light') {
      const pitch = { green: 1.3, yellow: 1, red: 0.6 }[event.light];
      fx.sound(event.light === 'red' ? 'buzz' : 'go', { volume: 0.4, pitch });
      return;
    }
    const at = this.cars.get(event.slot)?.car.position;
    const spot = { x: at?.x ?? 0, y: 1.4, z: at?.z ?? 0 };
    if (event.type === 'flash') {
      fx.sound('hit', { volume: 0.6 });
      fx.burst('impact', spot, '#ffffff');
      fx.burst('stars', spot);
    } else {
      fx.sound('cheer');
      fx.burst('confetti', { ...spot, y: 2 });
    }
  }

  protected sync(dt: number, logic: AmpelLogic): void {
    const lengths = logic.racers.map((racer) => racer.distance);
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const goal = (Math.max(...lengths) + mean) / 2 + AHEAD;
    this.anchor += (goal - this.anchor) * (this.ctx?.testMode ? 1 : Math.min(1, dt * 5));
    for (const [light, node] of this.lamps) node.setEnabled(light === logic.light);
    for (const [index, racer] of logic.racers.entries()) this.syncRacer(racer, index, logic, dt);
    this.syncRoad(logic);
    const finish = (R.course - this.anchor) * SCALE;
    this.goal?.setEnabled(finish < REACH);
    this.goal?.position.set(0, 0, finish);
    this.view?.follow(
      [
        { x: -3, z: 0.8 },
        { x: 3, z: 0.8 },
      ],
      dt,
    );
  }

  private lane(index: number, logic: AmpelLogic): number {
    return (index - (logic.racers.length - 1) / 2) * LANE;
  }

  private syncRacer(racer: Racer, index: number, logic: AmpelLogic, dt: number): void {
    const now = logic.clock.time;
    const x = this.lane(index, logic);
    const z = Math.max(-4, Math.min(7, (racer.distance - this.anchor) * SCALE));
    const nodes = this.cars.get(racer.slot);
    const fast = racer.speed > R.speed.green * 1.15;
    const rattle = Math.sin(now * 40 + index) * 0.004 * racer.speed;
    nodes?.car.position.set(x, 0.05 + Math.abs(rattle), z);
    // Beim Bremsen nickt das Auto nach vorn, bei Vollgas hebt es sich.
    if (nodes) nodes.car.rotation.x = racer.gas ? -0.006 * racer.speed : 0.012 * racer.speed;
    nodes?.flame.setEnabled(fast && !this.over);
    nodes?.flame.scaling.setAll(0.8 + Math.sin(now * 50) * 0.25);
    const figure = this.figures.get(racer.slot);
    figure?.place(x, z - 0.35, 0, 0.42 + Math.abs(rattle));
    figure?.show({ stunned: now < racer.stunUntil, moving: false }, dt, this.over);
  }

  private syncRoad(logic: AmpelLogic): void {
    const live = { dash: new Set<number>(), block: new Set<number>() };
    const lanes = logic.racers.length;
    const first = Math.ceil((this.anchor * SCALE - REACH) / DASH_GAP);
    for (let n = first; n * DASH_GAP < this.anchor * SCALE + REACH; n++) {
      const z = n * DASH_GAP - this.anchor * SCALE;
      for (let edge = 1; edge < lanes; edge++) {
        const key = n * 4 + edge;
        live.dash.add(key);
        this.pools?.dash.acquire(key).position.set(this.lane(edge, logic) - LANE / 2, 0, z);
      }
      if (n % 3 !== 0) continue;
      const side = n % 2 === 0 ? -1 : 1;
      live.block.add(n);
      this.pools?.block.acquire(n).position.set(side * 5.9, 0, z);
    }
    this.pools?.dash.retain(live.dash);
    this.pools?.block.retain(live.block);
  }
}

export const ampelRaser: Sdk.MinigameModule = {
  info: INFO,
  create: () => new AmpelRaser(),
};
