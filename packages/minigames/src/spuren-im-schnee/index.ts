/**
 * Spuren im Schnee (MG-092) – Ansicht: vier verschneite Schneisen von oben. Vor jeder Figur liegen
 * Reihen mit drei Tritten; die Tatzen zeigen den Weg und versinken nach und nach im Neuschnee.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  KitMinigame,
  LaneView,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  showAt,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SpurenBot } from './bot.ts';
import { SPUREN_IM_SCHNEE_INFO as INFO } from './info.ts';
import {
  COURSE,
  HUTS,
  SPUREN_RULES as R,
  SpurenLogic,
  type Hiker,
  type SpurenEvent,
} from './logic.ts';

const LANE = 3.9;
const LENGTH = 15;
const GLADE = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: LANE, length: LENGTH });
const NEAR = -LENGTH / 2;
const FAR = LENGTH / 2;
/** Abstand zweier Reihen und zweier Tritte (m). */
const ROW = 1.5;
const SIDE = 1.15;
const FRONT = -3.4;
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const SNOW: readonly PropPart[] = [
  ['box', [LANE * 4 + 0.6, 0.12, LENGTH + 0.6], '#d3e7ff', [0, 0.04, 0], { finish: 'matt' }],
  ...[-1, 0, 1].map((n): PropPart => {
    return ['box', [0.34, 0.5, LENGTH + 0.4], '#f4f9ff', [n * LANE, 0.2, 0], { finish: 'matt' }];
  }),
];
/** Drei Tritte einer Reihe, flache Mulden im Schnee. */
const TREADS: readonly PropPart[] = [-1, 0, 1].map((n): PropPart => {
  return ['cyl', [1, 1.04, 0.06], '#a3c9f0', [n * SIDE, 0.12, 0], { ...MATT, detail: 18 }];
});
/** Fuchstatze: ein Ballen, vier Zehen. */
const PAW: readonly PropPart[] = [
  ['ball', [0.5, 0.1, 0.42], '#7a4a24', [0, 0.17, -0.1], MATT],
  ...[-0.27, -0.1, 0.1, 0.27].map((x): PropPart => {
    return ['ball', [0.17, 0.09, 0.22], '#7a4a24', [x, 0.17, 0.24 - Math.abs(x) * 0.5], MATT];
  }),
];
const HOLE: readonly PropPart[] = [
  ['cyl', [0.95, 0.7, 0.05], '#4d6f96', [0, 0.17, 0], MATT],
  ['ring', [1, 0.2], '#ffffff', [0, 0.18, 0], MATT],
];
const HUT: readonly PropPart[] = [
  ['box', [0.7, 0.7, 0.7], '#a8703c', [-1.42, 0.45, 0], MATT],
  ['cyl', [0, 1.35, 0.6], '#c0392b', [-1.42, 1.05, 0], { ...MATT, detail: 4, rot: [0, 0.785] }],
  ['box', [LANE - 0.5, 0.05, 0.16], SLOT_COLOR, [0, 0.13, -0.62], LACK],
];
const FLAG: readonly PropPart[] = [
  ['cyl', [0.12, 0.12, 2.4], '#ffffff', [1.3, 1.2, 0], LACK],
  ['box', [1.1, 0.7, 0.06], '#e0233d', [0.72, 2, 0], { ...LACK, emissive: 0.2 }],
  ['box', [LANE - 0.5, 0.06, 0.6], '#ffd43b', [0, 0.13, 0], LACK],
];

interface Glade {
  readonly x: number;
  readonly flag: TransformNode;
}

class SpurenImSchnee extends KitMinigame<SpurenLogic, SpurenEvent> {
  private readonly view = new LaneView(1.7);
  private readonly lanes = new Map<Slot, Glade>();
  private rows: NodePool<TransformNode> | null = null;
  private paws: NodePool<TransformNode> | null = null;
  private holes: NodePool<TransformNode> | null = null;
  private readonly huts = new Map<Slot, TransformNode[]>();

  constructor() {
    super(INFO, 'spuren', SpurenLogic, SpurenBot);
  }

  protected async build(stage: MinigameStage, _logic: SpurenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', GLADE, { zoom: 0.74 });
    await buildArena(stage, GLADE, { ort: 'wald', kulisse: true });
    buildParts(stage, stage.node('schneeflaeche'), SNOW, 'schnee', 0);
    this.rows = await mergedPool(stage, 'schneedecke', TREADS, 40);
    this.paws = await mergedPool(stage, 'spur', PAW, 28);
    this.holes = await propPool(stage, 'schneeloch', HOLE, 6);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      this.huts.set(
        slot,
        [0, 1].map((n) => buildProp(stage, 'huette', HUT, `${slot}-${n}`, { x, slotColor })),
      );
      const flag = buildProp(stage, 'zielfahne', FLAG, slot, { x, hidden: true });
      this.lanes.set(slot, { x, flag });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SpurenLogic): SpurenEvent | null {
    return input.type === 'move' ? (logic.setStick(slot, input.x, input.y)[0] ?? null) : null;
  }

  protected override status(slot: Slot, logic: SpurenLogic) {
    const hiker = logic.hiker(slot);
    if (!hiker) return undefined;
    if (logic.isStuck(hiker)) return 'steckt fest';
    return logic.clock.time < hiker.gustUntil ? 'Schneeböe!' : undefined;
  }

  protected onEvent({ slot, type }: SpurenEvent, fx: Sdk.MinigameFx): void {
    const x = this.lanes.get(slot)?.x ?? 0;
    const at = { x, y: 0.6, z: this.view.at(slot) * ROW + FRONT };
    if (type === 'hop') fx.sound('tick', { volume: 0.35 });
    else if (type === 'hut') fx.sound('coin', { volume: 0.4 });
    else if (type === 'gust') {
      fx.sound('whoosh', { volume: 0.3, pitch: 0.7 });
      fx.burst('smoke', { ...at, z: at.z + 3 }, '#ffffff');
    } else if (type === 'stuck') {
      fx.sound('bump', { volume: 0.5, pitch: 0.7 });
      fx.burst('dust', at, '#ffffff');
    } else {
      fx.sound('cheer');
      fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: SpurenLogic, stage: MinigameStage): void {
    this.view.update(logic.hikers, dt, stage.ctx.testMode || dt === 0);
    const live = { rows: new Set<number>(), paws: new Set<number>(), holes: new Set<number>() };
    for (const hiker of logic.hikers) this.syncLane(hiker, logic, dt, live);
    this.rows?.retain(live.rows);
    this.paws?.retain(live.paws);
    this.holes?.retain(live.holes);
  }

  /** Wo die Reihe `row` (0 = erster Hüpfer) im Bild liegt. */
  private rowZ(slot: Slot, row: number): number {
    return this.view.place(slot, row + 1) * ROW + FRONT;
  }

  private syncLane(
    hiker: Hiker,
    logic: SpurenLogic,
    dt: number,
    live: { rows: Set<number>; paws: Set<number>; holes: Set<number> },
  ): void {
    const { distance, slot } = hiker;
    const lane = this.lanes.get(slot);
    if (!lane) return;
    const now = logic.clock.time;
    for (let row = Math.max(0, distance - 3); row < COURSE; row++) {
      const z = this.rowZ(slot, row);
      if (z > FAR - 0.6) break;
      if (z < NEAR + 0.6) continue;
      const key = row * 10 + slot;
      live.rows.add(key);
      this.rows?.acquire(key).position.set(lane.x, 0, z);
      const cover = logic.cover(hiker, row);
      if (cover >= 1) continue;
      live.paws.add(key);
      const paw = this.paws?.acquire(key);
      paw?.position.set(lane.x + (hiker.path[row] ?? 0) * SIDE, -cover * 0.16, z);
    }
    for (const tread of hiker.holes) {
      const key = slot * 10 + tread;
      live.holes.add(key);
      const z = this.rowZ(slot, distance);
      this.holes?.acquire(key).position.set(lane.x + tread * SIDE, 0, z);
    }
    const { from, to } = SpurenLogic.partOf(distance);
    for (const [n, hut] of (this.huts.get(slot) ?? []).entries()) {
      const at = n === 0 ? from : to;
      if (at < COURSE && HUTS.includes(at)) showAt(hut, this.rowZ(slot, at - 1), NEAR, FAR - 0.6);
      else hut.setEnabled(false);
    }
    showAt(lane.flag, this.rowZ(slot, COURSE - 1), NEAR, FAR);
    this.syncFigure(hiker, lane.x, now, dt, logic);
  }

  private syncFigure(hiker: Hiker, x: number, now: number, dt: number, logic: SpurenLogic): void {
    const figure = this.figures.get(hiker.slot);
    const stuck = logic.isStuck(hiker);
    const air = now < hiker.hopUntil ? 1 - (hiker.hopUntil - now) / R.hopS : 1;
    const z = this.view.at(hiker.slot) * ROW + FRONT + (stuck ? ROW : 0);
    const at = figure?.root.position;
    const goal = x + hiker.tread * SIDE;
    const side = at && dt > 0 ? at.x + (goal - at.x) * Math.min(1, dt * 14) : goal;
    figure?.place(side, z, 0, stuck ? -0.55 : 0.1 + Math.sin(air * Math.PI) * 0.7);
    figure?.show({ stunned: stuck, dashing: air < 1, moving: false }, dt, this.over);
  }
}

export const spurenImSchnee: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SpurenImSchnee(),
};
