/**
 * Klippen-Bremse (MG-107) – Ansicht: vier Aufziehautos sausen quer über den Küchentisch nach rechts.
 * Unter der Kante wartet der Hund mit offenem Maul.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  buildSlotPlate,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BremsBot } from './bot.ts';
import { KLIPPEN_BREMSE_INFO as INFO } from './info.ts';
import { BREMS_RULES as R, BremsLogic, type BremsEvent, type Car } from './logic.ts';

const TABLE = arenaLayout({ form: 'insel', halfX: 7, halfZ: 3.4, height: 1.6 });
const Y = TABLE.surfaceY;
/** Welt je Meter der Logik; bei `EDGE` ist die Tischkante. */
const SCALE = 0.62;
const EDGE = 7;
const LANE = 1.5;
/** Von der Stoßstange (Logik) bis zur Wagenmitte. */
const NOSE = 0.75;
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
const UP = Math.PI / 2;

const xOf = (at: number) => EDGE + at * SCALE;

const CAR: readonly PropPart[] = [
  ['box', [1.45, 0.36, 0.86], SLOT_COLOR, [0, 0.38, 0], LACK],
  ['box', [0.3, 0.26, 0.8], SLOT_COLOR, [-0.55, 0.66, 0], LACK],
  ['box', [0.12, 0.2, 0.7], '#ffffff', [0.74, 0.36, 0], LACK],
  ...[-0.45, 0.45].flatMap((x) =>
    [-0.46, 0.46].map((z): PropPart => {
      return ['cyl', [0.46, 0.46, 0.18], '#22262f', [x, 0.23, z], { ...MATT, rot: [UP] }];
    }),
  ),
];
const KEY: readonly PropPart[] = [
  ['cyl', [0.08, 0.08, 0.4], '#d9b24a', [-0.2, 0, 0], { ...LACK, rot: [0, 0, UP] }],
  ['ball', [0.12, 0.3, 0.26], '#d9b24a', [-0.42, 0.17, 0], LACK],
  ['ball', [0.12, 0.3, 0.26], '#d9b24a', [-0.42, -0.17, 0], LACK],
];
const LAMPS: readonly PropPart[] = [
  ['box', [0.1, 0.18, 0.22], '#ff2a1f', [-0.75, 0.45, -0.28], { ...LACK, emissive: 0.9 }],
  ['box', [0.1, 0.18, 0.22], '#ff2a1f', [-0.75, 0.45, 0.28], { ...LACK, emissive: 0.9 }],
];
/** Flecken mit Breite 1, werden auf ihre Länge skaliert. */
const BUTTER: readonly PropPart[] = [
  ['box', [1, 0.05, LANE * 4], '#ffe14d', [0, 0.02, 0], { finish: 'glanz', emissive: 0.15 }],
  ['box', [0.5, 0.07, LANE * 3.4], '#fff3a0', [0.05, 0.03, 0], { finish: 'glanz' }],
];
const CRUMBS: readonly PropPart[] = Array.from({ length: 28 }, (_, n): PropPart => {
  const size = 0.13 + (n % 4) * 0.03;
  const x = ((n * 7) % 11) / 11 - 0.45;
  return ['box', [size, 0.12, size], '#a8662a', [x, 0.05, (n / 27 - 0.5) * LANE * 3.8], MATT];
});
const RIM: readonly PropPart[] = [
  ['box', [0.16, 0.06, LANE * 4 + 0.6], '#ff3b30', [-0.08, 0.02, 0], { ...LACK, emissive: 0.3 }],
  ['box', [0.1, 0.05, LANE * 4 + 0.6], '#ffffff', [-0.9, 0.01, 0], MATT],
];
const DOG: readonly PropPart[] = [
  ['ball', [1.7, 1.4, 1.6], '#c98b4f', [0, 0.8, 0], LACK],
  ['ball', [0.95, 0.7, 0.9], '#f0d9b0', [-0.6, 0.55, -0.15], LACK],
  ['ball', [0.34], '#1d1410', [-1, 0.85, -0.2], LACK],
  ['ball', [0.5, 0.9, 0.3], '#8a5a3c', [0.2, 0.9, -0.85], LACK],
  ['ball', [0.5, 0.9, 0.3], '#8a5a3c', [0.2, 0.9, 0.85], LACK],
  ['ball', [0.26], '#ffffff', [-0.62, 1.25, -0.42], LACK],
  ['ball', [0.26], '#ffffff', [-0.62, 1.25, 0.3], LACK],
  ['ball', [0.13], '#1d1410', [-0.73, 1.28, -0.46], LACK],
  ['ball', [0.13], '#1d1410', [-0.73, 1.28, 0.26], LACK],
  ['ball', [0.5, 0.12, 0.4], '#ff6b81', [-0.95, 0.4, -0.15], LACK],
];

interface Rig {
  readonly z: number;
  readonly body: TransformNode;
  readonly key: TransformNode;
  readonly lamps: TransformNode;
}

class KlippenBremse extends KitMinigame<BremsLogic, BremsEvent> {
  private readonly rigs = new Map<Slot, Rig>();
  private readonly patches: Record<'butter' | 'crumbs', TransformNode | null> = {
    butter: null,
    crumbs: null,
  };
  private dog: TransformNode | null = null;

  constructor() {
    super(INFO, 'bremse', BremsLogic, BremsBot);
  }

  protected async build(stage: MinigameStage, _logic: BremsLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', TABLE, { zoom: 0.76, targetY: 1.3 });
    await buildArena(stage, TABLE, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'tischkante', RIM, 0, { x: EDGE, y: Y });
    this.patches.butter = buildProp(stage, 'butter', BUTTER, 0, { y: Y, hidden: true });
    this.patches.crumbs = buildProp(stage, 'kruemel', CRUMBS, 0, { y: Y, hidden: true });
    this.dog = buildProp(stage, 'hund', DOG, 0, { x: EDGE + 1.7, z: -0.6 });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const z = ((count - 1) / 2 - index) * LANE;
      const body = buildProp(stage, 'aufziehauto', CAR, slot, { y: Y, z, slotColor });
      const key = buildProp(stage, 'schluessel', KEY, slot, { parent: body, x: -0.72, y: 0.4 });
      const lamps = buildProp(stage, 'bremslicht', LAMPS, slot, { parent: body, hidden: true });
      buildSlotPlate(stage, player, { parent: body, x: 0.35, y: 0.58, radius: 0.28, flat: true });
      this.rigs.set(slot, { z, body, key, lamps });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.6 });
      figure.root.scaling.scaleInPlace(0.52);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BremsLogic): BremsEvent | null {
    if (input.type === 'press' && input.button === 'a') return logic.setBrake(slot, true);
    if (input.type === 'release' && input.button === 'a') return logic.setBrake(slot, false);
    return null;
  }

  protected override status(slot: Slot, logic: BremsLogic) {
    const car = logic.car(slot);
    if (logic.phase !== 'schau' || !car) return undefined;
    return car.state === 'fällt' ? 'vom Tisch' : `+${car.points}`;
  }

  protected override banner(logic: BremsLogic) {
    if (logic.phase !== 'bereit') return undefined;
    return logic.run + 1 === R.runs ? 'Letzter Lauf, zählt am meisten!' : `Lauf ${logic.run + 1}`;
  }

  protected onEvent(event: BremsEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'run': {
        fx.sound('tick', { volume: 0.5 });
        return;
      }
      case 'go': {
        fx.sound('go', { volume: 0.6 });
        return;
      }
      case 'result': {
        fx.sound(event.best.length > 0 ? 'score' : 'fall', { volume: 0.6 });
        for (const slot of event.best) {
          const at = this.rigs.get(slot)?.body.position;
          const color = this.figures.get(slot)?.player.color;
          if (at) fx.burst('confetti', { x: at.x, y: at.y + 0.8, z: at.z }, color);
        }
        return;
      }
      case 'brake':
      case 'stop':
      case 'fall': {
        const { car } = event;
        const at = { x: xOf(car.at), y: Y + 0.3, z: this.rigs.get(car.slot)?.z ?? 0 };
        if (event.type === 'brake') {
          fx.sound('whoosh', { volume: 0.4, pitch: 1.6 });
          fx.burst('dust', at);
        } else if (event.type === 'stop') fx.sound('pop', { volume: 0.4 });
        else {
          fx.sound('fall', { volume: 0.7 });
          fx.shake(0.12);
        }
      }
    }
  }

  protected sync(dt: number, logic: BremsLogic): void {
    const now = logic.clock.time;
    for (const kind of ['butter', 'crumbs'] as const) {
      const node = this.patches[kind];
      const patch = logic.patches.find((entry) => entry.kind === kind);
      node?.setEnabled(patch !== undefined);
      if (!node || !patch) continue;
      node.position.x = (xOf(patch.from) + xOf(patch.to)) / 2;
      node.scaling.x = (patch.to - patch.from) * SCALE;
    }
    const fallen = logic.cars.some(({ state, fellAt }) => state === 'fällt' && now < fellAt + 1.2);
    if (this.dog) {
      this.dog.position.y = fallen ? Math.abs(Math.sin(now * 12)) * 0.5 : Math.sin(now * 3) * 0.05;
      this.dog.rotation.z = fallen ? -0.35 : 0;
    }
    for (const car of logic.cars) this.syncCar(car, now, dt);
  }

  private syncCar(car: Car, now: number, dt: number): void {
    const rig = this.rigs.get(car.slot);
    if (!rig) return;
    const falling = car.state === 'fällt' ? now - car.fellAt : 0;
    const x = Math.min(xOf(car.at), EDGE + 2.6) - NOSE;
    const y = Math.max(Y - 5 * falling ** 2, -0.2);
    rig.body.position.set(x, y, rig.z);
    rig.body.rotation.z = -Math.min(1.5, falling * 4);
    const rolling = car.state === 'rollt';
    rig.key.rotation.x = rolling ? now * 14 : car.state === 'bereit' ? -now * 6 : 0;
    rig.lamps.setEnabled(car.braking && rolling);
    const figure = this.figures.get(car.slot);
    const drop = falling > 0 && y <= -0.2;
    figure?.place(x - 0.1, rig.z, UP, y + (drop ? 0.4 : 0.5));
    figure?.show({ stunned: drop, moving: false }, dt, this.over);
  }
}

export const klippenBremse: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KlippenBremse(),
};
