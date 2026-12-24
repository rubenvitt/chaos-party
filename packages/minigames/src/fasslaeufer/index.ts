/**
 * Fassläufer (MG-210) – Ansicht: von hinten auf vier Bäche, jeder mit eigener Tonne. Die nächste Tonne
 * leuchtet grün, sobald ein Sprung reicht. Der Balken zeigt das Tempo, ab Rot wird es rutschig.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  goalArch,
  KitMinigame,
  LaneView,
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
import { FassBot } from './bot.ts';
import { FASSLAEUFER_INFO as INFO } from './info.ts';
import { FASS_RULES as R, FassLogic, type FassEvent, type Rider } from './logic.ts';

const LANE = 3;
const LENGTH = 18;
const BROOK = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: LANE, length: LENGTH });
const NEAR = -LENGTH / 2;
const FAR = LENGTH / 2;
const WAVE_GAP = 3.5;
/** Die Tonnen rollen in der vorderen Bildhälfte, damit man weit voraussieht. */
const FRONT = -3;
/** Halbmesser der Tonne und Größe der Figur darauf. */
const RADIUS = 0.62;
const SMALL = 0.8;
const LACK = { finish: 'lack', detail: 16 } as const;
const ACROSS = [0, 0, Math.PI / 2];

const WATER: readonly PropPart[] = [
  ['box', [LANE - 0.3, 0.06, LENGTH], '#3b9fe0', [0, 0.03, 0], { finish: 'glanz' }],
];
const WAVE: readonly PropPart[] = [['box', [0.9, 0.03, 0.1], '#bfe6fb', [-0.4, 0.08, 0]]];
/** Regentonne, liegt quer und rollt nach +z. Die Latten machen das Rollen sichtbar. */
const BARREL: readonly PropPart[] = [
  ['cyl', [RADIUS * 2, RADIUS * 2, 1.7], '#a8703c', [0, 0, 0], { ...LACK, rot: ACROSS }],
  ...[-0.55, 0.55].map((x): PropPart => {
    const look = { ...LACK, rot: ACROSS };
    return ['cyl', [RADIUS * 2.1, RADIUS * 2.1, 0.16], SLOT_COLOR, [x, 0, 0], look];
  }),
  ...[0, 1, 2].map((n): PropPart => {
    const [y, z] = [Math.cos((n * Math.PI) / 1.5), Math.sin((n * Math.PI) / 1.5)];
    return ['box', [1.66, 0.14, 0.14], '#ffe0a8', [0, y * RADIUS, z * RADIUS], LACK];
  }),
];
const READY: readonly PropPart[] = [
  ['ring', [2.3, 0.18], '#3ddc6a', [0, 0.12, 0], { emissive: 0.8, detail: 28 }],
];
/** Tempoanzeige: volle Breite ist die Grenze, davor der rote Bereich. */
const GAUGE: readonly PropPart[] = [
  ['box', [1.5, 0.26, 0.05], '#2b2118', [0, 0, 0.03]],
  ['box', [0.24, 0.28, 0.06], '#ff3b30', [0.61, 0, 0.02], { emissive: 0.5 }],
];
const NEEDLE: readonly PropPart[] = [
  ['box', [1.4, 0.16, 0.05], '#ffd43b', [0.7, 0, -0.02], { emissive: 0.6 }],
];

interface Lane {
  readonly x: number;
  readonly own: TransformNode;
  readonly next: TransformNode;
  readonly ready: TransformNode;
  readonly gauge: TransformNode;
  readonly needle: TransformNode;
  readonly goal: TransformNode;
}

class Fasslaeufer extends KitMinigame<FassLogic, FassEvent> {
  private readonly view = new LaneView(3.4);
  private readonly lanes = new Map<Slot, Lane>();
  private waves: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'fass', FassLogic, FassBot);
  }

  protected async build(stage: MinigameStage, _logic: FassLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', BROOK, {
      position: { x: 0, y: 9.5, z: -14.5 },
      target: { x: 0, y: 0, z: 0.6 },
    });
    await buildArena(stage, BROOK, { ort: 'teich', kulisse: true });
    this.waves = await propPool(stage, 'bachwelle', WAVE, 24);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'bachlauf', WATER, slot, { x });
      const gauge = buildProp(stage, 'tempoanzeige', GAUGE, slot);
      const key = String(slot);
      this.lanes.set(slot, {
        ...{ x, gauge },
        own: buildProp(stage, 'tonne', BARREL, slot, { slotColor }),
        next: buildProp(stage, 'tonne', BARREL, `${key}n`, { slotColor }),
        ready: buildProp(stage, 'sprungring', READY, slot, { x, hidden: true }),
        needle: buildProp(stage, 'tempoanzeige', NEEDLE, `${key}f`, { x: -0.7, parent: gauge }),
        goal: buildProp(stage, 'zielbogen', goalArch(LANE - 0.4, 2.7), slot, { x, hidden: true }),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.9 });
      figure.root.scaling.scaleInPlace(SMALL);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FassLogic): FassEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: FassLogic) {
    const me = logic.rider(slot);
    if (!me) return undefined;
    if (me.resting) return 'A: abstoßen';
    if (logic.inWater(me)) return 'im Bach';
    if (logic.inReach(me)) return 'spring!';
    return me.speed > R.warnFrom ? 'zu schnell!' : undefined;
  }

  protected onEvent(event: FassEvent, fx: Sdk.MinigameFx): void {
    const at = {
      x: this.lanes.get(event.slot)?.x ?? 0,
      y: 0.6,
      z: this.view.at(event.slot) + FRONT,
    };
    switch (event.type) {
      case 'step':
        fx.sound('tick', { volume: 0.35 });
        return;
      case 'hop':
        fx.sound('whoosh', { volume: 0.35, pitch: 1.4 });
        return;
      case 'land':
        fx.sound(event.tight ? 'score' : 'pop', { volume: 0.45 });
        if (event.tight) fx.burst('sparkle', { ...at, y: 1.4 });
        return;
      case 'slip':
      case 'crash':
        fx.sound(event.type === 'crash' ? 'hit' : 'bump', { volume: 0.6 });
        fx.burst('splash', at);
        return;
      case 'back':
        fx.sound('pop', { volume: 0.35, pitch: 0.8 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: FassLogic, stage: MinigameStage): void {
    this.view.update(logic.riders, dt, stage.ctx.testMode || dt === 0);
    const waves = new Set<number>();
    for (const rider of logic.riders) {
      const lane = this.lanes.get(rider.slot);
      if (!lane) continue;
      const start = this.view.place(rider.slot, 0) + FRONT;
      for (let n = Math.ceil((NEAR + 0.2 - start) / WAVE_GAP); ; n++) {
        const z = start + n * WAVE_GAP;
        if (z > FAR - 0.2) break;
        const key = (n + 9) * 10 + rider.slot;
        waves.add(key);
        this.waves?.acquire(key).position.set(lane.x, 0, z);
      }
      this.syncOne(rider, lane, logic, dt);
    }
    this.waves?.retain(waves);
  }

  private syncOne(rider: Rider, lane: Lane, logic: FassLogic, dt: number): void {
    const { slot } = rider;
    const figure = this.figures.get(slot);
    if (!figure) return;
    const now = logic.clock.time;
    const z = this.view.at(slot) + FRONT;
    const wet = logic.inWater(rider) && !this.over;
    const air = logic.inAir(rider);
    // Im Flug bleibt die alte Tonne zurück, die nächste kommt näher.
    const left = air ? Math.max(0, rider.airUntil - now) : 0;
    const flown = air ? R.airS - left : 0;
    lane.own.position.set(lane.x, RADIUS, z - flown * rider.speed);
    showAt(lane.own, lane.own.position.z, NEAR, FAR);
    const ahead = air ? left * rider.speed : rider.gap;
    lane.next.position.set(lane.x, RADIUS, 0);
    showAt(lane.next, z + ahead, NEAR, FAR - RADIUS);
    const turn = this.over || rider.resting ? 0 : dt / RADIUS;
    lane.own.rotation.x += (air || wet ? R.drift : rider.speed) * turn;
    lane.next.rotation.x += R.drift * turn;
    lane.ready.setEnabled(logic.inReach(rider) && !rider.resting && !this.over);
    lane.ready.position.z = z + ahead;
    showAt(lane.goal, this.view.place(slot, R.course) + FRONT, NEAR, FAR);
    const fast = rider.speed > R.warnFrom && !air && !wet;
    const sway = fast ? Math.sin(now * 22) * 0.18 : 0;
    const arc = air ? Math.sin((flown / R.airS) * Math.PI) * 1.1 : 0;
    const y = wet ? -0.35 + Math.sin(now * 6) * 0.08 : RADIUS * 2 + arc;
    // Man läuft gegen die Rollrichtung an und schaut deshalb zurück zur Kamera.
    figure.place(lane.x + sway + (wet ? 0.9 : 0), z, air ? 0 : Math.PI, y);
    const moving = !rider.resting && !wet && !this.over;
    figure.show({ stunned: wet || fast, moving, dashing: air }, dt, this.over);
    lane.gauge.setEnabled(!this.over);
    lane.gauge.position.set(lane.x, 0.75, z - 1.5);
    lane.needle.scaling.x = air ? 0.02 : Math.max(0.02, Math.min(1, rider.speed / R.slipAt));
  }
}

export const fasslaeufer: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Fasslaeufer(),
};
