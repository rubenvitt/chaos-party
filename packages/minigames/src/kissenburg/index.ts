/**
 * Kissenburg (MG-022) – Ansicht: ein Riesenbett im Spielzimmer. Das Kissen über dem Kopf wächst
 * beim Ausholen. Wer getroffen wird, steckt in einer Federwolke. Gegen Rundenende schrumpft die
 * Matratze zur Mitte.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, fallHeight, walkerFigureState } from '@chaos-party/minigame-kit';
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
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KissenBot } from './bot.ts';
import { KISSENBURG_INFO as INFO } from './info.ts';
import { KISSEN_RULES as R, KissenLogic, type KissenEvent, type Sleeper } from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: R.halfX + 1.6, halfZ: R.halfZ + 1.4 });
/** Oberkante der Matratze. */
const BED_Y = 0.95;
const WOOD = '#a8683c';
const MATT = { finish: 'matt', detail: 12 } as const;

/** Bettgestell: Lattenboden, Pfosten und hohes Kopfteil hinten. */
const FRAME: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 0.7, 0.3, R.halfZ * 2 + 0.7], WOOD, [0, 0.2, 0], MATT],
  ['box', [R.halfX * 2 + 0.7, 2.1, 0.25], WOOD, [0, 1.05, R.halfZ + 0.6], MATT],
  ['ball', [0.7], '#ffd43b', [-R.halfX - 0.2, 2.3, R.halfZ + 0.6], { finish: 'lack', detail: 14 }],
  ['ball', [0.7], '#ffd43b', [R.halfX + 0.2, 2.3, R.halfZ + 0.6], { finish: 'lack', detail: 14 }],
];
/** Matratze mit Streifen; wird zum Rundenende im Ganzen kleiner. */
const MATTRESS: readonly PropPart[] = [
  ['box', [R.halfX * 2, 0.6, R.halfZ * 2], '#ffffff', [0, BED_Y - 0.32, 0], MATT],
  ...[-2, -1, 0, 1, 2].map((n): PropPart => {
    const color = n % 2 ? '#8fc7f2' : '#ffb3cf';
    return ['box', [1, 0.03, R.halfZ * 2 - 0.1], color, [n * 2, BED_Y - 0.01, 0], MATT];
  }),
];
const PILLOW: readonly PropPart[] = [
  ['ball', [0.95, 0.42, 0.7], '#ffffff', [0, 0, 0], MATT],
  ['box', [0.12, 0.44, 0.5], '#4dabf7', [0, 0, 0], MATT],
];
const RAISED: readonly PropPart[] = [
  ['ball', [0.95, 0.42, 0.7], '#ffffff', [0, 0, 0], MATT],
  ['box', [0.24, 0.44, 0.52], SLOT_COLOR, [0, 0, 0], { ...MATT, emissive: 0.3 }],
];
const FEATHERS: readonly PropPart[] = [
  ...[0, 1, 2, 3].map((n): PropPart => {
    const [x, z] = [Math.cos(n * 1.6) * 0.45, Math.sin(n * 1.6) * 0.45];
    return ['ball', [0.95], '#ffffff', [x, 1 + (n % 2) * 0.55, z], { ...MATT, alpha: 0.82 }];
  }),
  ...[0, 1, 2, 3, 4].map((n): PropPart => {
    const at = [Math.cos(n * 1.3) * 0.95, 0.6 + n * 0.32, Math.sin(n * 1.3) * 0.95];
    return ['box', [0.34, 0.04, 0.12], '#eef6ff', at, { rot: [n, n * 2, 0.4] }];
  }),
];

class Kissenburg extends KitMinigame<KissenLogic, KissenEvent> {
  private mattress: TransformNode | null = null;
  private pillows: NodePool<TransformNode> | null = null;
  private readonly gear = new Map<Slot, Record<'raised' | 'feathers', TransformNode>>();

  constructor() {
    super(INFO, 'kissen', KissenLogic, KissenBot);
  }

  protected async build(stage: MinigameStage, _logic: KissenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ROOM, { zoom: 0.72, targetY: 0.8 });
    await buildArena(stage, ROOM, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'bettgestell', FRAME, 0);
    await stage.pace();
    this.mattress = buildProp(stage, 'matratze', MATTRESS, 0);
    this.pillows = await propPool(stage, 'kissen', PILLOW, 6);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.gear.set(slot, {
        raised: buildProp(stage, 'wurfkissen', RAISED, slot, { slotColor, hidden: true }),
        feathers: buildProp(stage, 'federwolke', FEATHERS, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KissenLogic): KissenEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    if (input.type === 'press' && input.button === 'a') logic.windUp(slot);
    return input.type === 'release' && input.button === 'a' ? logic.throwPillow(slot) : null;
  }

  protected override status(slot: Slot, logic: KissenLogic) {
    const who = logic.sleeper(slot);
    if (!who || logic.phase === 'pause') return undefined;
    if (!logic.inBed(who)) return 'aus dem Bett';
    return logic.charge(who) >= 1 ? 'Loslassen!' : undefined;
  }

  protected override banner(logic: KissenLogic) {
    if (logic.phase === 'pause') return logic.round > 0 ? 'Gleich geht es weiter!' : undefined;
    return logic.size < 1 ? 'Das Bett wird kleiner!' : undefined;
  }

  protected onEvent(event: KissenEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'round': {
        fx.sound('go', { volume: 0.6 });
        return;
      }
      case 'throw': {
        fx.sound('whoosh', { volume: 0.3 + event.pillow.power * 0.4 });
        return;
      }
      case 'gone': {
        this.pillows?.release(event.pillow.id);
        return;
      }
      case 'hit': {
        this.pillows?.release(event.pillow.id);
        const { x, z } = event.who;
        fx.sound('bump', { pitch: 1.3 - event.pillow.power * 0.5 });
        fx.burst('confetti', { x, y: BED_Y + 1.1, z }, '#ffffff');
        fx.shake(event.pillow.power * 0.25);
        return;
      }
      case 'fall': {
        fx.sound('fall');
        fx.burst('dust', { x: event.who.x, y: 0.3, z: event.who.z });
        return;
      }
      case 'won': {
        fx.sound('cheer', { volume: 0.6 });
        for (const { x, z } of event.who) fx.burst('stars', { x, y: BED_Y + 1.8, z });
      }
    }
  }

  protected sync(dt: number, logic: KissenLogic): void {
    const now = logic.clock.time;
    const { size } = logic;
    const wobble = size < 1 && !this.over ? 1 + Math.sin(now * 30) * 0.006 : 1;
    this.mattress?.scaling.set(size * wobble, 1, size * wobble);
    for (const { id, x, z, vx, vz, until } of logic.pillows) {
      const node = this.pillows?.acquire(id);
      node?.position.set(x, BED_Y + 0.95, z);
      node?.rotation.set(0, Math.atan2(vx, vz) + (until - now) * 14, 0.3);
    }
    for (const who of logic.sleepers) this.syncSleeper(who, logic, now, dt);
  }

  private syncSleeper(who: Sleeper, logic: KissenLogic, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    const y = BED_Y + (logic.inBed(who) ? 0 : fallHeight(who, now, BED_Y - 0.36));
    figure?.place(who.x, who.z, who.heading, y);
    figure?.show(walkerFigureState(who, now), dt, this.over);
    const gear = this.gear.get(who.slot);
    if (!gear) return;
    const charge = logic.charge(who);
    gear.raised.setEnabled(who.chargeAt !== null && !this.over);
    gear.raised.scaling.setAll(0.55 + charge * 0.75);
    const back = 0.1 + charge * 0.45;
    const shiver = charge >= 1 ? Math.sin(now * 40) * 0.04 : 0;
    const [sin, cos] = [Math.sin(who.heading), Math.cos(who.heading)];
    gear.raised.position.set(who.x - sin * back + shiver, y + 1.75, who.z - cos * back);
    gear.raised.rotation.set(-charge * 0.7, who.heading, 0);
    const left = who.featherUntil - now;
    gear.feathers.setEnabled(left > 0 && !this.over);
    gear.feathers.position.set(who.x, y, who.z);
    gear.feathers.rotation.y = now * 1.4;
    gear.feathers.scaling.setAll(Math.min(1, 0.4 + left * 1.2));
  }
}

export const kissenburg: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kissenburg(),
};
