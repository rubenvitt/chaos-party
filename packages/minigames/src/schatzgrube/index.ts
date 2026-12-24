/**
 * Schatzgrube (MG-102) – Ansicht: vier Schächte im Querschnitt, darin steigt überall dasselbe
 * Wasser. Je tiefer die Schicht, desto größer der Schatz, der darin glitzert.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { GrubenBot } from './bot.ts';
import { SCHATZGRUBE_INFO as INFO } from './info.ts';
import { GRUBEN_RULES as R, GrubenLogic, type GrubenEvent } from './logic.ts';

const FOREST = arenaLayout({ form: 'eckig', halfX: 7.6, halfZ: 1.8 });
const LANE = 3.6;
const WIDE = 2.3;
/** Höhe einer Schicht und der Erdoberfläche. */
const LAYER = 0.46;
const TOP = R.rock * LAYER + 0.35;
const FIGURE = 0.72;
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const UP = Math.PI / 2;

const yOf = (depth: number) => TOP - depth * LAYER;

/** Rückwand der Grube mit Schichten, die nach unten dunkler werden. */
const SHAFT: readonly PropPart[] = [
  ...['#b98350', '#a06f42', '#865a36', '#6d482c'].map((color, n): PropPart => {
    const height = 3 * LAYER;
    return ['box', [WIDE, height, 0.2], color, [0, TOP - height * (n + 0.5), 0.9], MATT];
  }),
  ['box', [WIDE, 0.35, 1.9], '#59606b', [0, 0.17, 0.1], MATT],
];
const WALL: readonly PropPart[] = [
  ['box', [LANE - WIDE, TOP, 1.9], '#8d5f3a', [0, TOP / 2, 0.1], MATT],
  ['box', [LANE - WIDE, 0.22, 2], '#5fa845', [0, TOP + 0.05, 0.1], MATT],
];
/** Erde, die noch nicht ausgehoben ist (Höhe 1, wird skaliert). */
const SOIL: readonly PropPart[] = [['box', [WIDE, 1, 1.3], '#a97548', [0, 0.5, 0.15], MATT]];
const TURF: readonly PropPart[] = [
  ['box', [WIDE, 0.12, 1.34], '#c79057', [0, 0, 0.15], MATT],
  ['box', [WIDE * 0.6, 0.13, 0.1], SLOT_COLOR, [0, 0.02, -0.52], LACK],
];
/** Grundwasser vor allen Gruben und Wänden: So sieht jeder, wie hoch es schon steht. */
const tide = (width: number): PropPart[] => [
  ['box', [width, 1, 0.06], '#2f8fe0', [0, 0.5, -0.92], { alpha: 0.6, finish: 'glanz' }],
];
const foam = (width: number): PropPart[] => [
  ['box', [width, 0.1, 0.12], '#e6f7ff', [0, 0, -0.93], LACK],
];
const BUBBLE: readonly PropPart[] = [
  ['ball', [0.34], '#ffffff', [-0.6, 0, -0.8], LACK],
  ['ball', [0.24], '#ffffff', [0.1, 0.22, -0.8], LACK],
  ['ball', [0.3], '#ffffff', [0.7, -0.05, -0.8], LACK],
];
const GEM: readonly PropPart[] = [
  ['cyl', [0, 0.4, 0.24], '#ffd43b', [0, 0.12, 0], { ...LACK, detail: 6, emissive: 0.35 }],
  ['cyl', [0.4, 0, 0.3], '#ffd43b', [0, -0.15, 0], { ...LACK, detail: 6, emissive: 0.35 }],
];
const MOLE: readonly PropPart[] = [
  ['ball', [0.9, 0.85, 0.8], '#4a3b46', [0, 0, 0], LACK],
  ['ball', [0.26], '#ff9fb0', [0, 0.02, -0.42], LACK],
  ['ball', [0.13], '#ffffff', [-0.2, 0.2, -0.36], LACK],
  ['ball', [0.13], '#ffffff', [0.2, 0.2, -0.36], LACK],
  ['box', [0.3, 0.12, 0.2], '#ffb8c4', [-0.42, -0.3, -0.3], LACK],
  ['box', [0.3, 0.12, 0.2], '#ffb8c4', [0.42, -0.3, -0.3], LACK],
];
const ARROW: readonly PropPart[] = [
  ['cyl', [0.7, 0, 0.55], '#ff3b30', [0, 0, 0], { ...LACK, detail: 4, emissive: 0.4 }],
];

interface Pit extends Record<'soil' | 'turf', TransformNode> {
  readonly x: number;
}

class Schatzgrube extends KitMinigame<GrubenLogic, GrubenEvent> {
  private readonly pits = new Map<Slot, Pit>();
  private gems: NodePool<TransformNode> | null = null;
  private bubbles: NodePool<TransformNode> | null = null;
  private water: TransformNode | null = null;
  private foam: TransformNode | null = null;
  private mole: TransformNode | null = null;
  private arrow: TransformNode | null = null;

  constructor() {
    super(INFO, 'grube', GrubenLogic, GrubenBot);
  }

  protected async build(stage: MinigameStage, _logic: GrubenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', FOREST, { zoom: 0.84, targetY: 4.4 });
    await buildArena(stage, FOREST, { ort: 'wald', kulisse: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'schacht', SHAFT, slot, { x });
      buildProp(stage, 'erdwand', WALL, slot, { x: x - LANE / 2 });
      this.pits.set(slot, {
        x,
        soil: buildProp(stage, 'erde', SOIL, slot, { x, y: 0.35 }),
        turf: buildProp(stage, 'grubenboden', TURF, slot, { x, slotColor }),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.75 });
      figure.root.scaling.scaleInPlace(FIGURE);
      this.figures.set(slot, figure);
    }
    buildProp(stage, 'erdwand', WALL, 0, { x: (count / 2) * LANE });
    const width = (count + 1) * LANE - WIDE;
    this.water = buildProp(stage, 'wasser', tide(width), 0, { y: 0.35 });
    this.foam = buildProp(stage, 'schaum', foam(width), 0);
    this.gems = await mergedPool(stage, 'schatz', GEM, count * 4);
    this.bubbles = await mergedPool(stage, 'blasen', BUBBLE, count);
    this.mole = buildProp(stage, 'maulwurf', MOLE, 0, { hidden: true });
    this.arrow = buildProp(stage, 'warnpfeil', ARROW, 0, { hidden: true });
  }

  protected input(slot: Slot, input: MinigameInput, logic: GrubenLogic): GrubenEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.dig(slot) : logic.climb(slot);
  }

  protected override status(slot: Slot, logic: GrubenLogic) {
    const pot = logic.bank.pot(slot);
    return pot > 0 ? `+${pot} im Rucksack` : undefined;
  }

  protected override banner(logic: GrubenLogic) {
    if (logic.mole) return 'Da wühlt der Maulwurf!';
    if (logic.gush) return 'Es blubbert, gleich schwappt es!';
    return logic.clock.finale ? 'Letzte Flut, alles doppelt!' : undefined;
  }

  protected onEvent(event: GrubenEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'bubble') {
      fx.sound('splash', { volume: 0.35, pitch: 0.6 });
      return;
    }
    const { digger } = event;
    const at = { x: this.pits.get(digger.slot)?.x ?? 0, y: yOf(digger.depth) + 0.4, z: -0.7 };
    const color = this.figures.get(digger.slot)?.player.color;
    switch (event.type) {
      case 'dig': {
        fx.sound('hit', { volume: 0.35, pitch: 1.5 - digger.floor * 0.05 });
        fx.burst('dust', at, '#b98350');
        return;
      }
      case 'rock': {
        fx.sound('bump', { volume: 0.4 });
        return;
      }
      case 'climb': {
        fx.sound('whoosh', { volume: 0.35, pitch: 1.3 });
        return;
      }
      case 'safe': {
        if (event.amount === 0) return;
        fx.sound('coin', { volume: 0.7 });
        fx.burst('sparkle', { ...at, y: TOP + 1 }, color);
        return;
      }
      case 'washed': {
        fx.sound('splash', { volume: 0.8 });
        fx.burst('splash', at);
        fx.shake(0.15);
        return;
      }
      case 'mole': {
        fx.sound('buzz', { volume: 0.4, pitch: 0.8 });
        return;
      }
      case 'stolen': {
        fx.sound('fall', { volume: 0.7 });
        fx.burst('dust', at, '#4a3b46');
      }
    }
  }

  protected sync(dt: number, logic: GrubenLogic): void {
    const now = logic.clock.time;
    const level = Math.max(0.36, yOf(logic.water));
    this.water?.scaling.set(1, level - 0.35, 1);
    this.foam?.position.set(0, level + Math.sin(now * 3) * 0.03, 0);
    this.gems?.releaseAll();
    this.bubbles?.releaseAll();
    for (const digger of logic.diggers) {
      const pit = this.pits.get(digger.slot);
      if (!pit) continue;
      const floor = yOf(digger.floor);
      pit.soil.scaling.y = Math.max(0.01, floor - 0.35);
      pit.turf.position.y = floor;
      if (logic.gush) {
        const y = level + Math.abs(Math.sin(now * 9)) * 0.3;
        this.bubbles?.acquire(digger.slot).position.set(pit.x, y, -0.2);
      }
      // Die nächsten Schätze schauen aus der Erde.
      for (let deeper = 1; deeper <= 3; deeper++) {
        const depth = digger.floor + deeper;
        const gem = depth <= R.rock ? this.gems?.acquire(digger.slot * 20 + depth) : undefined;
        const side = ((depth * 7) % 5) / 5 - 0.4;
        gem?.position.set(pit.x + side * 1.5, yOf(depth) + LAYER / 2, -0.56);
        gem?.scaling.setAll(0.45 + depth * 0.06);
      }
      const figure = this.figures.get(digger.slot);
      const resting = digger.state === 'pause' || digger.state === 'nass';
      figure?.place(pit.x + 0.1, 0, Math.PI * 0.9, yOf(digger.depth) + 0.05);
      const climbing = digger.state === 'klettern';
      figure?.show(
        { stunned: resting && digger.state === 'nass', moving: climbing },
        dt,
        this.over,
      );
    }
    this.syncMole(logic, now);
  }

  private syncMole(logic: GrubenLogic, now: number): void {
    const { mole } = logic;
    this.mole?.setEnabled(mole !== null);
    this.arrow?.setEnabled(mole !== null);
    if (!mole || !this.mole || !this.arrow) return;
    const x = this.pits.get(mole.target.slot)?.x ?? 0;
    const y = yOf(mole.target.depth) + 0.45;
    const near = 1 - Math.max(0, mole.at - now) / R.moleWarnS;
    this.mole.position.set(x + LANE / 2 - near * 0.8, y, -0.95);
    this.mole.rotation.z = Math.sin(now * 20) * 0.12;
    this.arrow.position.set(x, y + 2.1 + Math.sin(now * 10) * 0.12, -0.9);
    this.arrow.rotation.y = UP * now;
  }
}

export const schatzgrube: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Schatzgrube(),
};
