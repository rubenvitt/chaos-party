/**
 * Bach-Hüpfen (MG-082) – Ansicht: von oben auf den Bach, Ufer vorn und hinten. Schildkröten
 * wackeln und sinken, bevor sie abtauchen. Ein Ring in Slot-Farbe zeigt, wohin man springt.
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
import { BachBot } from './bot.ts';
import { BACH_HUEPFEN_INFO as INFO } from './info.ts';
import { BACH_RULES as R, BachLogic, type BachEvent, type Cell, type Hopper } from './logic.ts';

const CELL = { x: 1.75, z: 1.6 };
const SHORE = arenaLayout({ form: 'eckig', halfX: 6.4, halfZ: 7.4 });
const TOP = 0.32;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const WATER: readonly PropPart[] = [
  ['box', [13.4, 0.1, CELL.z * 7.2], '#3b9fe0', [0, 0.05, 0], { finish: 'glanz' }],
];
const WAVE: readonly PropPart[] = [
  ['box', [1.2, 0.03, 0.09], '#bfe6fb', [0, 0.115, 0]],
  ['box', [0.7, 0.03, 0.08], '#bfe6fb', [0.6, 0.115, 0.3]],
];
const STONE: readonly PropPart[] = [
  ['cyl', [1.15, 1.35, 0.34], '#a9b0b8', [0, 0.15, 0], MATT],
  ['ball', [0.5, 0.1, 0.36], '#7fae55', [0.22, 0.32, 0.2], MATT],
];
const TURTLE: readonly PropPart[] = [
  ['ball', [1.3, 0.56, 1.3], '#3f9a4d', [0, 0.1, 0], LACK],
  ['ball', [0.66, 0.2, 0.66], '#8bd46a', [0, 0.31, 0], LACK],
  ['ball', [0.42], '#a6dd7c', [0, 0.18, -0.78], LACK],
  // Vier Füße aus einem Teil: die Ecken eines flachen Quadrats schauen unter dem Panzer hervor.
  [
    'cyl',
    [1.85, 1.85, 0.12],
    '#a6dd7c',
    [0, 0.08, 0],
    { ...LACK, detail: 4, rot: [0, Math.PI / 4] },
  ],
];
const TARGET: readonly PropPart[] = [
  ['ring', [1.2, 0.12], SLOT_COLOR, [0, 0, 0], { emissive: 0.6, detail: 26, scale: [1, 0.4, 1] }],
];

/** Feldmitte im Bild. */
function spot({ col, row }: Cell): { x: number; z: number } {
  return { x: (col - (R.cols - 1) / 2) * CELL.x, z: (row - R.rows / 2) * CELL.z };
}

class BachHuepfen extends KitMinigame<BachLogic, BachEvent> {
  private stones: TransformNode[] = [];
  private readonly targets = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'bach', BachLogic, BachBot);
  }

  protected async build(stage: MinigameStage, logic: BachLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', SHORE, { zoom: 0.84 });
    await buildArena(stage, SHORE, { ort: 'teich', kulisse: true });
    buildProp(stage, 'bach', WATER, 0);
    for (let n = 0; n < 9; n++) {
      const at = { x: ((n * 3.7) % 11) - 5.4, z: (n % 6) * 1.7 - 4.6 };
      buildProp(stage, 'bachwelle', WAVE, n, at);
    }
    for (const stone of logic.stones) {
      await stage.pace();
      const node = stone.turtle
        ? buildProp(stage, 'schildkroete', TURTLE, stone.id)
        : buildProp(stage, 'trittstein', STONE, stone.id);
      node.rotation.y = stone.turtle ? (stone.id % 5) - 2 : stone.id;
      this.stones.push(node);
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.targets.set(slot, buildProp(stage, 'zielmarke', TARGET, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BachLogic): BachEvent | null {
    if (input.type === 'move') logic.aim(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.hop(slot) : null;
  }

  protected override status(slot: Slot, logic: BachLogic) {
    const me = logic.hopper(slot);
    if (!me) return undefined;
    if (me.swimUntil > 0) return 'platsch!';
    return logic.way(me) === 1 ? 'nach oben' : 'zurück';
  }

  protected onEvent(event: BachEvent, fx: Sdk.MinigameFx, logic: BachLogic): void {
    if ('stone' in event) {
      const at = { ...spot(event.stone), y: 0.2 };
      fx.sound(event.type === 'dive' ? 'splash' : 'pop', { volume: 0.25, pitch: 1.3 });
      if (event.type === 'dive') fx.burst('splash', at);
      return;
    }
    const me = logic.hopper(event.slot);
    const at = { ...spot(me ?? { col: 3, row: 4 }), y: 0.4 };
    switch (event.type) {
      case 'hop':
        fx.sound('whoosh', { volume: 0.25, pitch: 1.4 });
        return;
      case 'land':
        fx.sound('tick', { volume: 0.4 });
        return;
      case 'bank':
        fx.sound('score', { volume: 0.7 });
        fx.burst('sparkle', at);
        return;
      case 'boing':
        fx.sound('bump', { volume: 0.6, pitch: 1.2 });
        return;
      case 'splash':
        fx.sound('splash');
        fx.burst('splash', at);
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: BachLogic): void {
    const now = logic.clock.time;
    for (const stone of logic.stones) {
      const node = this.stones[stone.id];
      const { x, z } = spot(stone);
      if (!stone.turtle) {
        node?.position.set(x, 0, z);
        continue;
      }
      const up = stone.awayUntil === 0;
      node?.setEnabled(up);
      const load = stone.loadedAt < 0 ? 0 : (now - stone.loadedAt) / R.diveS;
      // Unruhig, sobald jemand draufsteht, am Ende sinkt sie sichtbar.
      const shiver = load > 0.3 ? Math.sin(now * 40) * 0.05 * load : 0;
      node?.position.set(x + shiver, -0.28 * load * load + Math.sin(now * 2 + stone.id) * 0.03, z);
    }
    for (const hopper of logic.hoppers) this.syncOne(hopper, logic, dt);
  }

  private syncOne(hopper: Hopper, logic: BachLogic, dt: number): void {
    const { slot } = hopper;
    const figure = this.figures.get(slot);
    const target = this.targets.get(slot);
    if (!figure || !target) return;
    const now = logic.clock.time;
    const swims = hopper.swimUntil > 0 && !this.over;
    const aim = logic.target(hopper);
    const [from, to] = [spot(hopper.from), spot(hopper)];
    const span = hopper.landAt - hopper.hopAt;
    const part = hopper.hopping ? Math.min(1, (now - hopper.hopAt) / span) : 1;
    const lift = hopper.hopping ? 4 * part * (1 - part) * 1.1 : 0;
    const x = from.x + (to.x - from.x) * part;
    const z = from.z + (to.z - from.z) * part;
    const ground = hopper.row === 0 || hopper.row === R.rows ? 0.05 : TOP;
    const y = swims ? -0.75 + Math.sin(now * 6) * 0.08 : ground + lift;
    const goal = spot(aim);
    const turn = Math.atan2(goal.x - to.x, goal.z - to.z);
    figure.place(x, z, hopper.hopping ? figure.root.rotation.y : turn, y);
    figure.show({ stunned: swims, dashing: hopper.hopping, moving: false }, dt, this.over);
    target.setEnabled(!hopper.hopping && !swims && !this.over);
    // Leicht versetzte Größen: So sieht man auch zwei Ringe auf demselben Stein.
    target.scaling.setAll(0.85 + slot * 0.09);
    target.position.set(goal.x, TOP + 0.1, goal.z);
  }
}

export const bachHuepfen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BachHuepfen(),
};
