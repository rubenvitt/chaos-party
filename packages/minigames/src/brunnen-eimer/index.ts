/**
 * Brunnen-Eimer (MG-108) – Ansicht: vier aufgeschnittene Brunnen nebeneinander, jeder mit Fass. Das
 * Seil zittert und wird rot, wenn es bald reißt; im Fass sieht man, wer vorn liegt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BrunnenBot } from './bot.ts';
import { BRUNNEN_EIMER_INFO as INFO } from './info.ts';
import { BRUNNEN_RULES as R, BrunnenLogic, type BrunnenEvent, type Well } from './logic.ts';

const GLADE = arenaLayout({ form: 'eckig', halfX: 7.8, halfZ: 2.2 });
const LANE = 3.8;
const MATT = { finish: 'matt', detail: 20 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
const UP = Math.PI / 2;
/** Höhe der Winde und tiefste Lage des Eimers (Aufhängung). */
const AXLE = 5.1;
const HIGH = 4.1;
const LOW = 1.1;
const SHAFT = -0.55;
const BARREL = 1.15;
const BARREL_H = 2.5;

const SHELL: readonly PropPart[] = [
  ['box', [1.9, 3.1, 0.3], '#5c6472', [0, 1.65, 0.7], MATT],
  ['box', [0.32, 3.1, 1.1], '#9aa3b2', [-1, 1.65, 0.2], MATT],
  ['box', [0.32, 3.1, 1.1], '#9aa3b2', [1, 1.65, 0.2], MATT],
  ['box', [2.5, 0.3, 1.3], '#b7bfcc', [0, 3.2, 0.35], MATT],
  ['box', [0.18, 2.4, 0.18], '#7a5230', [-1, 4.2, 0.2], MATT],
  ['box', [0.18, 2.4, 0.18], '#7a5230', [1, 4.2, 0.2], MATT],
  ['box', [2.7, 0.14, 1.1], SLOT_COLOR, [0, 5.75, -0.02], { ...LACK, rot: [0.5] }],
  ['box', [1.7, 0.75, 0.9], '#2f8fe0', [0, 0.48, 0.2], { alpha: 0.75, finish: 'glanz' }],
];
const WINCH: readonly PropPart[] = [
  ['cyl', [0.34, 0.34, 1.9], '#a8784a', [0, 0, 0], { ...MATT, rot: [0, 0, UP] }],
  ['box', [0.1, 0.6, 0.1], '#59606b', [1.2, 0.25, 0], LACK],
  ['cyl', [0.12, 0.12, 0.42], '#e0c48a', [1.38, 0.52, 0], { ...LACK, rot: [0, 0, UP] }],
];
const ROPE: readonly PropPart[] = [['box', [0.1, 1, 0.1], '#e0c48a', [0, -0.5, 0], MATT]];
const TENSE: readonly PropPart[] = [
  ['box', [0.17, 1, 0.17], '#ff3b30', [0, -0.5, 0], { ...MATT, emissive: 0.6 }],
];
const BUCKET: readonly PropPart[] = [
  ['cyl', [0.95, 0.7, 0.8], '#c98b4f', [0, -0.75, 0], MATT],
  ['ring', [0.96, 0.1], '#59606b', [0, -0.5, 0], LACK],
  ['ring', [0.9, 0.07], '#59606b', [0, -0.35, 0], { ...LACK, rot: [UP] }],
];
/** Wasser im Eimer: ein Balken davor, der mit der Füllung wächst. */
const LOAD: readonly PropPart[] = [['box', [0.62, 0.7, 0.08], '#3f4754', [0, -0.75, -0.48], MATT]];
const FILL: readonly PropPart[] = [
  ['box', [0.5, 0.6, 0.1], '#39b6ff', [0, 0.3, -0.5], { ...LACK, emissive: 0.4 }],
];
const CASK: readonly PropPart[] = [
  ['cyl', [1.15, 1.15, BARREL_H], '#a8662a', [0, BARREL_H / 2, 0.3], MATT],
  ['ring', [1.2, 0.12], '#59606b', [0, 0.5, 0.3], LACK],
  ['ring', [1.2, 0.12], '#59606b', [0, BARREL_H - 0.45, 0.3], LACK],
  ['box', [0.5, BARREL_H - 0.2, 0.1], '#3f4754', [0, BARREL_H / 2, -0.3], MATT],
];
const LEVEL: readonly PropPart[] = [
  ['box', [0.4, BARREL_H - 0.3, 0.12], SLOT_COLOR, [0, (BARREL_H - 0.3) / 2, -0.33], LACK],
];
const KNOT: readonly PropPart[] = [
  ['box', [0.1, 0.8, 0.1], '#e0c48a', [0, -0.4, 0], MATT],
  ['ball', [0.24], '#e0c48a', [0, -0.85, 0], MATT],
];

type Part = 'winch' | 'rope' | 'tense' | 'bucket' | 'fill' | 'level' | 'knot';
interface Plant extends Record<Part, TransformNode> {
  readonly x: number;
}

class BrunnenEimer extends KitMinigame<BrunnenLogic, BrunnenEvent> {
  private readonly plants = new Map<Slot, Plant>();

  constructor() {
    super(INFO, 'brunnen', BrunnenLogic, BrunnenBot);
  }

  protected async build(stage: MinigameStage, _logic: BrunnenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', GLADE, {
      position: { x: 0, y: 5.7, z: -16.6 },
      target: { x: 0, y: 3.2, z: 0 },
    });
    await buildArena(stage, GLADE, { ort: 'wald', kulisse: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'brunnen', SHELL, slot, { x: x + SHAFT, slotColor });
      buildProp(stage, 'fass', CASK, slot, { x: x + BARREL });
      const bucket = buildProp(stage, 'eimer', BUCKET, slot, { x: x + SHAFT, z: -0.1 });
      buildProp(stage, 'eimerfenster', LOAD, slot, { parent: bucket });
      const at = { x: x + SHAFT, y: AXLE, z: -0.1 };
      this.plants.set(slot, {
        x,
        bucket,
        winch: buildProp(stage, 'winde', WINCH, slot, at),
        rope: buildProp(stage, 'seil', ROPE, slot, at),
        tense: buildProp(stage, 'seilrot', TENSE, slot, { ...at, hidden: true }),
        knot: buildProp(stage, 'seilrest', KNOT, slot, { ...at, hidden: true }),
        fill: buildProp(stage, 'eimerwasser', FILL, slot, { parent: bucket, y: -1.06 }),
        level: buildProp(stage, 'pegel', LEVEL, slot, { x: x + BARREL, y: 0.15, slotColor }),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.75 });
      figure.root.scaling.scaleInPlace(0.75);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BrunnenLogic): BrunnenEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.pull(slot) : logic.tip(slot);
  }

  protected override status(slot: Slot, logic: BrunnenLogic) {
    const well = logic.well(slot);
    if (well?.state === 'gerissen') return 'Seil gerissen';
    if (well && well.strain > R.creak * 0.85) return 'Seil knarzt!';
    return `von ${R.barrel}`;
  }

  protected override banner({ clock }: BrunnenLogic) {
    return clock.finale ? 'Gleich ist Feierabend!' : undefined;
  }

  protected onEvent(event: BrunnenEvent, fx: Sdk.MinigameFx): void {
    const { well } = event;
    const x = this.plants.get(well.slot)?.x ?? 0;
    const at = { x: x + SHAFT, y: this.heightOf(well) - 0.6, z: -0.6 };
    const color = this.figures.get(well.slot)?.player.color;
    switch (event.type) {
      case 'pull': {
        fx.sound('tick', { volume: 0.18 });
        return;
      }
      case 'creak': {
        fx.sound('buzz', { volume: 0.35, pitch: 0.5 + well.strain });
        return;
      }
      case 'dip': {
        fx.sound('splash', { volume: 0.25 });
        return;
      }
      case 'tip': {
        fx.sound('splash', { volume: 0.4, pitch: 1.3 });
        fx.burst('splash', at);
        return;
      }
      case 'snap': {
        fx.sound('fall', { volume: 0.7 });
        fx.burst('splash', { ...at, y: 1 });
        fx.shake(0.12);
        return;
      }
      case 'pour':
      case 'full': {
        fx.sound(event.type === 'full' ? 'cheer' : 'coin', { volume: 0.6 });
        fx.burst('splash', { x: x + BARREL, y: BARREL_H + 0.3, z: -0.2 }, color);
      }
    }
  }

  private heightOf({ depth }: Well): number {
    return HIGH - depth * (HIGH - LOW);
  }

  protected sync(dt: number, logic: BrunnenLogic): void {
    for (const well of logic.wells) this.syncOne(well, logic, dt);
  }

  private syncOne(well: Well, logic: BrunnenLogic, dt: number): void {
    const plant = this.plants.get(well.slot);
    if (!plant) return;
    const now = logic.clock.time;
    const torn = well.state === 'gerissen';
    const tension = Math.min(1, well.strain / R.creak);
    const shiver = tension > 0.8 ? Math.sin(now * 70) * 0.05 * tension : 0;
    const y = torn ? LOW - 0.45 : this.heightOf(well);
    const pouring = well.state === 'giesst';
    plant.bucket.position.set(plant.x + SHAFT + shiver + (pouring ? 0.55 : 0), y, -0.1);
    plant.bucket.rotation.z = pouring ? -1.1 : torn ? 0.6 : shiver;
    plant.fill.scaling.y = Math.max(0.01, well.water / R.bucket);
    const tense = !torn && tension > 0.8;
    plant.rope.setEnabled(!torn && !tense);
    plant.tense.setEnabled(tense);
    plant.knot.setEnabled(torn);
    for (const rope of [plant.rope, plant.tense]) {
      rope.scaling.y = Math.max(0.05, AXLE - y);
      rope.position.x = plant.x + SHAFT + shiver;
    }
    const spin = well.turns * 1.05;
    const { rotation } = plant.winch;
    rotation.x += (spin - rotation.x) * (dt === 0 ? 1 : Math.min(1, dt * 18));
    plant.level.scaling.y = Math.max(0.01, logic.board.get(well.slot) / R.barrel);
    const figure = this.figures.get(well.slot);
    const cranking = Math.abs(spin - rotation.x) > 0.2;
    figure?.place(plant.x + 0.42, -1.25, cranking ? -UP * 0.6 : Math.PI);
    figure?.show({ stunned: torn, moving: cranking }, dt, this.over);
  }
}

export const brunnenEimer: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BrunnenEimer(),
};
