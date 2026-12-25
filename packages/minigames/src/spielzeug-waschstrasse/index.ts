/**
 * Spielzeug-Waschstraße (MG-159) – Ansicht: vier Waschbuchten, schräg von oben. Jeder Matschfleck
 * ist ein eigener Klecks und schrumpft beim Reiben. In der Mitte schüttelt sich der Hund, die Plane
 * in Slot-Farbe deckt das Auto zu. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { WaschBot } from './bot.ts';
import { SPIELZEUG_WASCHSTRASSE_INFO as INFO } from './info.ts';
import { SPOTS, WASCH_RULES as R, WaschLogic, type Bay, type WaschEvent } from './logic.ts';

const HALL = arenaLayout({ form: 'eigenbereiche', zoneHalf: 2.3, gap: 1.9 });
/** Autos sind im Bild größer als in den Regeln, damit man die Flecken gut sieht. */
const BIG = 1.35;
const TOP = 1.02;
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const [W, L] = [R.halfX * 2 * BIG, R.halfZ * 2 * BIG];

const car = (paint: string, trim: string): readonly PropPart[] => [
  ['box', [W + 0.1, 0.5, L + 0.2], paint, [0, 0.5, 0], LACK],
  ['box', [W - 0.2, 0.34, L - 0.9], paint, [0, 0.84, 0], LACK],
  ['box', [0.24, 0.36, L + 0.24], trim, [0, 0.86, 0], LACK],
  ['box', [W, 0.24, 0.1], '#c5e8ff', [0, 0.86, L / 2 - 0.42], LACK],
  ...[-1, 1].flatMap((x): PropPart[] =>
    [-0.32, 0.32].map((z): PropPart => {
      const at = [x * (W / 2), 0.32, z * L];
      return ['cyl', [0.62, 0.62, 0.3], '#2b2b33', at, { ...MATT, rot: [0, 0, Math.PI / 2] }];
    }),
  ),
];
const CAR = car('#74c0fc', '#ffffff');
/** Rennauto: Gold, Flügel und Nummernschild, zählt dreifach. */
const RACER: readonly PropPart[] = [
  ...car('#ffd43b', '#e8590c'),
  ['box', [W + 0.5, 0.1, 0.4], '#e8590c', [0, 1.3, -L / 2], LACK],
  ['box', [0.12, 0.5, 0.2], '#3b3b44', [-0.6, 1.05, -L / 2], MATT],
  ['box', [0.12, 0.5, 0.2], '#3b3b44', [0.6, 1.05, -L / 2], MATT],
];
const MUD: readonly PropPart[] = [
  ['ball', [0.84, 0.16, 0.78], '#7a4a24', [0, 0, 0], { ...MATT, detail: 8 }],
  ['ball', [0.36, 0.14, 0.4], '#7a4a24', [0.34, 0, 0.26], { ...MATT, detail: 6 }],
];
const SPONGE: readonly PropPart[] = [
  ['box', [0.8, 0.34, 0.6], '#ffe066', [0, 0.17, 0], MATT],
  ['box', [0.82, 0.12, 0.62], SLOT_COLOR, [0, 0.38, 0], MATT],
  ['ball', [0.4], '#ffffff', [-0.42, 0.08, 0.2], { ...LACK, detail: 8 }],
  ['ball', [0.32], '#ffffff', [0.44, 0.06, -0.16], { ...LACK, detail: 8 }],
  ['ball', [0.28], '#ffffff', [0.12, 0.06, 0.36], { ...LACK, detail: 8 }],
];
const TARP: readonly PropPart[] = [
  ['box', [W + 0.7, 0.12, L + 0.6], SLOT_COLOR, [0, 1.6, 0], LACK],
  ['box', [W + 0.7, 0.8, 0.08], SLOT_COLOR, [0, 1.22, -L / 2 - 0.3], LACK],
  ['box', [W + 0.72, 0.14, 0.34], '#ffffff', [0, 1.62, 0.5], MATT],
  ['box', [W + 0.72, 0.14, 0.34], '#ffffff', [0, 1.62, -0.5], MATT],
];
const DOG: readonly PropPart[] = [
  ['ball', [0.86, 0.8, 1.5], '#a8703c', [0, 0.72, 0], MATT],
  ['ball', [0.7, 0.68, 0.68], '#a8703c', [0, 1.28, 0.74], MATT],
  ['ball', [0.36, 0.3, 0.42], '#fff3d6', [0, 1.16, 1.06], MATT],
  ['ball', [0.16], '#22222a', [0, 1.24, 1.26], LACK],
  ['box', [0.14, 0.5, 0.3], '#5c3a1e', [-0.38, 1.24, 0.7], MATT],
  ['box', [0.14, 0.5, 0.3], '#5c3a1e', [0.38, 1.24, 0.7], MATT],
  ['box', [0.14, 0.14, 0.7], '#5c3a1e', [0, 1.1, -0.9], { ...MATT, rot: [0.7] }],
  ...[-1, 1].flatMap((x): PropPart[] =>
    [-0.45, 0.45].map((z): PropPart => {
      return ['cyl', [0.24, 0.26, 0.6], '#7a4a24', [x * 0.26, 0.3, z], MATT];
    }),
  ),
];

interface Kit {
  readonly x: number;
  readonly z: number;
  readonly car: TransformNode;
  readonly racer: TransformNode;
  readonly sponge: TransformNode;
  readonly tarp: TransformNode;
}

class SpielzeugWaschstrasse extends KitMinigame<WaschLogic, WaschEvent> {
  private readonly kits = new Map<Slot, Kit>();
  private mud: NodePool<TransformNode> | null = null;
  private dog: TransformNode | null = null;
  /** Wann zuletzt gebellt wurde: Von da an läuft der Hund herein. */
  private cameAt = -99;

  constructor() {
    super(INFO, 'wasch', WaschLogic, WaschBot);
  }

  protected async build(stage: MinigameStage, _logic: WaschLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', HALL, { zoom: 0.86, targetY: 0.4 });
    await buildArena(stage, HALL, { ort: 'spielzimmer', players: ctx.players, kulisse: true });
    this.dog = buildProp(stage, 'matschhund', DOG, 0, { hidden: true });
    this.mud = await mergedPool(stage, 'matschfleck', MUD, ctx.players.length * SPOTS.length);
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const { x, z } = HALL.zones[index] ?? { x: 0, z: 0 };
      await stage.pace();
      this.kits.set(slot, {
        ...{ x: x + 0.55, z },
        car: buildProp(stage, 'spielzeugauto', CAR, slot),
        racer: buildProp(stage, 'rennauto', RACER, slot, { hidden: true }),
        sponge: buildProp(stage, 'schwamm', SPONGE, slot, { slotColor }),
        tarp: buildProp(stage, 'plane', TARP, slot, { slotColor, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: WaschLogic): WaschEvent | null {
    if (input.type === 'move') return logic.steer(slot, input.x, input.y);
    if (input.type === 'pick') return null;
    if (input.button === 'a') return logic.cover(slot, input.type === 'press');
    return input.type === 'press' ? logic.send(slot) : null;
  }

  protected override status(slot: Slot, logic: WaschLogic) {
    const bay = logic.bay(slot);
    return bay ? `(${Math.floor(logic.share(bay) * 100)} % rein)` : undefined;
  }

  protected override banner(logic: WaschLogic) {
    return logic.shakeAt - logic.clock.time < R.warnS ? 'Der Hund! Plane hoch!' : undefined;
  }

  protected onEvent(event: WaschEvent, fx: Sdk.MinigameFx, logic: WaschLogic): void {
    if (!('slot' in event)) {
      if (event.type === 'shake') {
        fx.sound('splash');
        fx.burst('splash', { x: 0, y: 1.2, z: 0 }, '#7a4a24');
        return;
      }
      this.cameAt = logic.clock.time;
      fx.sound('buzz', { volume: 0.4, pitch: 1.6 });
      return;
    }
    const { x = 0, z = 0 } = this.kits.get(event.slot) ?? {};
    const at = { x, y: 1.4, z };
    switch (event.type) {
      case 'splash':
        fx.burst('splash', at, '#7a4a24');
        return;
      case 'dry':
        fx.sound('tick', { volume: 0.3 });
        return;
      case 'out':
        fx.sound(event.clean ? 'coin' : 'tick', { pitch: event.points > 20 ? 1.3 : 1 });
        if (event.clean) fx.burst(event.points > 20 ? 'confetti' : 'sparkle', at);
    }
  }

  protected sync(dt: number, logic: WaschLogic): void {
    const now = logic.clock.time;
    this.mud?.recycle();
    for (const bay of logic.bays) this.syncBay(bay, now, dt);
    this.mud?.sweep();
    // Der Hund läuft von hinten herein, schüttelt sich in der Mitte und läuft vorn hinaus.
    const { dog } = this;
    const age = now - this.cameAt;
    const stay = R.warnS + R.shakeS;
    dog?.setEnabled(age < stay + 1.2);
    const z = age < R.warnS ? (R.warnS - age) * 4.4 : age > stay ? (stay - age) * 6 : 0;
    dog?.position.set(0, Math.abs(Math.sin(age * 11)) * 0.12, z);
    const shaking = age >= R.warnS && age < stay;
    if (dog) dog.rotation.set(0, Math.PI, shaking ? Math.sin(now * 55) * 0.45 : 0);
  }

  private syncBay(bay: Bay, now: number, dt: number): void {
    const { cars, covered, dirt, racer, readyAt, rubbing, slot } = bay;
    const kit = this.kits.get(slot);
    if (!kit) return;
    const { car: plain, sponge, tarp, x } = kit;
    // Neue Autos rollen von hinten herein.
    const z = kit.z + Math.max(0, (readyAt - now) / R.rollS) ** 2 * (cars > 0 ? 3.4 : 0);
    plain.setEnabled(!racer);
    kit.racer.setEnabled(racer);
    for (const node of [plain, kit.racer]) node.position.set(x, 0, z);
    for (const [n, spot] of SPOTS.entries()) {
      const left = dirt[n] ?? 0;
      if (left <= 0) continue;
      const blob = this.mud?.acquire(slot * 100 + n);
      blob?.position.set(x + spot.x * BIG, TOP + 0.03, z + spot.z * BIG);
      blob?.scaling.set(0.4 + left * 0.7, 1, 0.4 + left * 0.7);
      if (blob) blob.rotation.y = n * 1.7 + cars;
    }
    tarp.setEnabled(covered);
    tarp.position.set(x, 0, z);
    const wash = !covered && now >= readyAt;
    sponge.position.set(x + bay.x * BIG, wash ? TOP + 0.06 : 1.8, kit.z + bay.z * BIG);
    const figure = this.figures.get(slot);
    figure?.place(kit.x - 1.95, kit.z - 0.2, Math.PI * 0.62);
    figure?.show({ stunned: false, moving: rubbing, dashing: covered }, dt, this.over);
  }
}

export const spielzeugWaschstrasse: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SpielzeugWaschstrasse(),
};
