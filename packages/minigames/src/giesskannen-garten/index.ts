/**
 * Gießkannen-Garten (MG-063) – Ansicht: ein großes Beet, alle Blumen durcheinander. Jede trägt ein
 * Schild mit dem Symbol ihres Platzes. Der Wasserbogen fällt dorthin, wo das Zielkreuz liegt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, throwArc } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildCrosshair,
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
import { GartenBot } from './bot.ts';
import { GIESSKANNEN_GARTEN_INFO as INFO } from './info.ts';
import {
  GARTEN_RULES as R,
  GartenLogic,
  spotAt,
  type Flower,
  type GartenEvent,
  type Gardener,
} from './logic.ts';

const BED = arenaLayout({ form: 'eckig', halfX: 6.6, halfZ: 4.4 });
const STAND_Z = -6;
const WATER = '#57c7ff';
const DROPS = 4;
const MATT = { finish: 'matt', detail: 10 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const SOIL: readonly PropPart[] = [
  ['box', [12.8, 0.14, 8.3], '#8a5a3c', [0, 0.05, 0], MATT],
  ...[-1.5, -0.5, 0.5, 1.5].map((row): PropPart => [
    'box',
    [12.4, 0.08, 1.1],
    '#a26f49',
    [0, 0.12, row * R.gapZ],
    MATT,
  ]),
];
const STEM: readonly PropPart[] = [
  ['cyl', [0.12, 0.14, 1], '#3f9d3a', [0, 0.5, 0], MATT],
  ['ball', [0.98, 0.1, 0.24], '#54b848', [0, 0.4, 0], MATT],
];
const HEAD: readonly PropPart[] = [
  // Zwei gekreuzte Blattpaare ergeben vier Blütenblätter (wenige Draw Calls).
  ...[0, 1].map((n): PropPart => {
    const rot = [0, (n + 0.5) * (Math.PI / 2), 0];
    return ['ball', [1.06, 0.18, 0.46], SLOT_COLOR, [0, n * 0.02, 0], { ...LACK, rot }];
  }),
  ['ball', [0.36, 0.28, 0.36], '#ffd43b', [0, 0.06, 0], LACK],
];
const WEED: readonly PropPart[] = [
  ['cyl', [0, 0.2, 1.1], '#4a6b2a', [0.3, 0.5, -0.1], { ...MATT, rot: [0, 0, -0.4] }],
  ['cyl', [0, 0.2, 1.2], '#3c5a22', [-0.3, 0.5, 0], { ...MATT, rot: [0, 0, 0.45] }],
  ['ball', [0.24], '#8f4fc9', [0.5, 0.95, -0.1], MATT],
];
const CAN: readonly PropPart[] = [
  ['cyl', [0.56, 0.62, 0.6], SLOT_COLOR, [0, 0, 0], LACK],
  ['cyl', [0.12, 0.16, 0.8], SLOT_COLOR, [0, 0.12, 0.5], { ...LACK, rot: [0.9] }],
];
/** Füllstand neben der Figur. */
const GAUGE: readonly PropPart[] = [['box', [0.34, 1.7, 0.12], '#2b2426', [0, 0.85, 0.06], MATT]];
const LEVEL: readonly PropPart[] = [
  ['box', [0.24, 1, 0.12], WATER, [0, 0.5, -0.05], { ...LACK, emissive: 0.5 }],
];
const DROP: readonly PropPart[] = [
  ['ball', [0.3, 0.34, 0.3], WATER, [0, 0, 0], { ...LACK, detail: 6, emissive: 0.35 }],
];
const PUDDLE: readonly PropPart[] = [
  ['disc', [R.splash * 2], WATER, [0, 0, 0], { ...LACK, detail: 24, alpha: 0.5, emissive: 0.3 }],
];

interface Tools {
  readonly aim: TransformNode;
  readonly can: TransformNode;
  readonly level: TransformNode;
  readonly puddle: TransformNode;
  readonly drops: readonly TransformNode[];
  readonly x: number;
}
type Plant = Record<'root' | 'stem' | 'head' | 'weed', TransformNode>;

class GiesskannenGarten extends KitMinigame<GartenLogic, GartenEvent> {
  private readonly tools = new Map<Slot, Tools>();
  private plants: Plant[] = [];

  constructor() {
    super(INFO, 'garten', GartenLogic, GartenBot);
  }

  protected async build(stage: MinigameStage, logic: GartenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', BED, { zoom: 0.96, targetY: -0.6 });
    await buildArena(stage, BED, { ort: 'garten', kulisse: true });
    buildProp(stage, 'beet', SOIL, 0);
    const byslot = new Map(ctx.players.map((player) => [player.slot, player]));
    for (const { id, owner } of logic.flowers) {
      const player = byslot.get(owner);
      if (!player) continue;
      await stage.pace();
      const root = buildProp(stage, 'blume', [], id, { y: 0.15 });
      buildSlotPlate(
        stage,
        player,
        { parent: root, y: 0.36, z: -0.62, radius: 0.3, rim: false },
        id,
      );
      this.plants.push({
        root,
        stem: buildProp(stage, 'stiel', STEM, id, { parent: root }),
        head: buildProp(stage, 'bluete', HEAD, id, { parent: root, slotColor: player.color }),
        weed: buildProp(stage, 'unkraut', WEED, id, { parent: root, hidden: true }),
      });
    }
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = ((index + 0.5) / ctx.players.length - 0.5) * 11;
      await stage.pace();
      const gauge = buildProp(stage, 'fuellrahmen', GAUGE, slot, { x: x - 0.95, z: STAND_Z });
      this.tools.set(slot, {
        x,
        aim: buildCrosshair(stage, player, { flat: true }),
        can: buildProp(stage, 'kanne', CAN, slot, { slotColor }),
        level: buildProp(stage, 'fuellstand', LEVEL, slot, { parent: gauge, y: 0.05 }),
        puddle: buildProp(stage, 'pfuetze', PUDDLE, slot, { y: 0.2, hidden: true }),
        drops: Array.from({ length: DROPS }, (_, n) =>
          buildProp(stage, 'tropfen', DROP, slot * 10 + n, { hidden: true }),
        ),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: GartenLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    if (input.type === 'pick') return null;
    return input.button === 'a' ? logic.hold(slot, input.type === 'press') : null;
  }

  protected override status(slot: Slot, logic: GartenLogic) {
    const who = logic.gardener(slot);
    if (who?.dry) return 'füllt nach …';
    return who && who.tank < 0.25 ? 'fast leer' : undefined;
  }

  protected onEvent(event: GartenEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'dry': {
        fx.sound('pop', { volume: 0.3, pitch: 0.5 });
        return;
      }
      case 'finale': {
        fx.sound('buzz', { volume: 0.4 });
        return;
      }
      case 'stage':
      case 'bloom':
      case 'choked': {
        const { x, y: z } = spotAt(event.spot);
        const at = { x, y: 1, z };
        if (event.type === 'choked') {
          fx.sound('lose', { volume: 0.2, pitch: 1.5 });
          fx.burst('dust', at, '#4a6b2a');
          return;
        }
        const blooms = event.type === 'bloom';
        fx.sound(blooms ? 'coin' : 'tick', { volume: blooms ? 0.6 : 0.35, pitch: 1.2 });
        const color = this.figures.get(event.flower.owner)?.player.color;
        fx.burst(blooms ? 'confetti' : 'sparkle', at, color);
      }
    }
  }

  protected sync(dt: number, logic: GartenLogic): void {
    const now = logic.clock.time;
    for (const flower of logic.flowers) this.syncFlower(flower, now);
    for (const who of logic.gardeners) this.syncGardener(who, now, dt);
  }

  private syncFlower({ growth, id, kind, spot, weed, wet }: Flower, now: number): void {
    const plant = this.plants[id];
    if (!plant) return;
    const { x, y: z } = spotAt(spot);
    plant.root.position.set(x, 0.15, z + 0.2);
    // Von klein bis groß: Die Sorte sieht man schon an der Knospe.
    const size = 0.75 + kind * 0.32;
    const height = (0.35 + growth * 0.85) * size;
    plant.stem.scaling.set(size, height, size);
    plant.stem.rotation.z = Math.sin(now * (wet ? 14 : 2) + id) * (wet ? 0.1 : 0.05);
    plant.head.position.y = height;
    plant.head.rotation.x = -0.6;
    plant.head.scaling.setAll(size * (0.45 + growth * 0.75));
    plant.weed.setEnabled(weed > 0.05);
    plant.weed.scaling.setAll(0.4 + weed * 0.9);
  }

  private syncGardener(who: Gardener, now: number, dt: number): void {
    const { dropX, dropY, dry, pouring, slot, tank } = who;
    const tools = this.tools.get(slot);
    const figure = this.figures.get(slot);
    if (!tools || !figure) return;
    const { aim, can, drops, level, puddle, x } = tools;
    const pours = pouring && !this.over;
    const heading = Math.atan2(dropX - x, dropY - STAND_Z);
    const from = { x: x + Math.sin(heading) * 0.9, y: 1.35, z: STAND_Z + Math.cos(heading) * 0.9 };
    aim.setEnabled(!this.over);
    aim.position.set(who.x, 0.45, who.y);
    can.position.set(from.x - Math.sin(heading) * 0.3, 1, from.z - Math.cos(heading) * 0.3);
    can.rotation.set(pours ? 0.5 : 0, heading, 0);
    level.scaling.y = Math.max(0.02, tank * 1.6);
    puddle.setEnabled(pours);
    puddle.position.set(dropX, 0.2 + slot * 0.01, dropY);
    for (const [n, drop] of drops.entries()) {
      drop.setEnabled(pours);
      if (!pours) continue;
      const share = (n / DROPS + now * 1.8) % 1;
      const at = throwArc(from, { x: dropX, y: 0.2, z: dropY }, share, 1.6);
      drop.position.set(at.x, at.y, at.z);
    }
    figure.place(x, STAND_Z, this.over ? Math.PI : heading);
    figure.show({ stunned: false, moving: false, dashing: dry && now % 0.8 < 0.3 }, dt, this.over);
  }
}

export const giesskannenGarten: Sdk.MinigameModule = {
  info: INFO,
  create: () => new GiesskannenGarten(),
};
