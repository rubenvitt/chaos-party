/**
 * Krebsgang (MG-089) – Ansicht: fest auf den Strand zwischen zwei Sandburgen. Jeder reitet einen
 * Krebs, der zum Stick schaut und quer dazu läuft. Vor jeder Welle blinkt die Seite, von der sie
 * kommt.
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
import { KrebsBot } from './bot.ts';
import { KREBSGANG_INFO as INFO } from './info.ts';
import { KREBS_RULES as R, KrebsLogic, type Crab, type KrebsEvent } from './logic.ts';

const BEACH = arenaLayout({ form: 'eckig', halfX: 8.6, halfZ: 5 });
const DEEP = BEACH.area.halfZ * 2 - 3;
const SMALL = 0.78;
const MATT = { finish: 'matt', detail: 12 } as const;
const WATER = { finish: 'glanz', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const SAND: readonly PropPart[] = [
  ['box', [17.4, 0.05, 10.2], '#f4d79a', [0, 0.03, 0], MATT],
  ['box', [1.5, 0.03, 10], '#ffe9bd', [-R.goalX - 0.9, 0.06, 0], MATT],
  ['box', [1.5, 0.03, 10], '#ffe9bd', [R.goalX + 0.9, 0.06, 0], MATT],
];
/** Krebs, schaut nach +z, Scheren vorn. */
const CRAB: readonly PropPart[] = [
  ['ball', [1.3, 0.6, 0.95], SLOT_COLOR, [0, 0.4, 0], LACK],
  ['ball', [0.46, 0.34, 0.5], SLOT_COLOR, [-0.62, 0.42, 0.62], LACK],
  ['ball', [0.46, 0.34, 0.5], SLOT_COLOR, [0.62, 0.42, 0.62], LACK],
  ['ball', [0.2], '#ffffff', [-0.2, 0.74, 0.42], LACK],
  ['ball', [0.2], '#ffffff', [0.2, 0.74, 0.42], LACK],
  ['box', [1.75, 0.08, 0.1], '#8a3b1c', [0, 0.22, 0.14], MATT],
  ['box', [1.75, 0.08, 0.1], '#8a3b1c', [0, 0.22, -0.2], MATT],
];
const CASTLE: readonly PropPart[] = [
  ['cyl', [0.9, 1.2, 1.1], '#e0b56a', [0, 0.55, 0], MATT],
  ['cyl', [0.6, 0.8, 0.8], '#e9c481', [0, 1.45, 0], MATT],
  ['cyl', [0.05, 0.05, 1], '#ffffff', [0, 2.2, 0], LACK],
  ['box', [0.6, 0.36, 0.05], '#e0233d', [0.32, 2.5, 0], LACK],
];
const ROCK: readonly PropPart[] = [
  ['ball', [1.1, 0.9, 1], '#8f9aa8', [0, 0.28, 0], MATT],
  ['ball', [0.6, 0.45, 0.6], '#a9b4c0', [0.3, 0.5, 0.2], MATT],
];
/** Wellenkamm, rollt nach +x. */
const WAVE: readonly PropPart[] = [
  ['cyl', [1.4, 1.4, DEEP], '#3b9fe0', [0, 0.1, 0], { ...WATER, rot: [Math.PI / 2] }],
  ['box', [3, 0.12, DEEP], '#7cc8f2', [-1.7, 0.08, 0], { alpha: 0.7 }],
  ['cyl', [0.42, 0.42, DEEP], '#ffffff', [0.5, 0.68, 0], { detail: 10, rot: [Math.PI / 2] }],
];
const WARNING: readonly PropPart[] = [
  ['box', [0.5, 0.1, DEEP], '#ffffff', [-0.4, 0.1, 0], { emissive: 0.7 }],
  ...[-3, 0, 3].map((z): PropPart => {
    const look = { emissive: 0.8, detail: 3, rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.3] };
    return ['cyl', [0, 1.1, 0.9], '#ff5a3c', [2.3, 1, z], look];
  }),
];

class Krebsgang extends KitMinigame<KrebsLogic, KrebsEvent> {
  private readonly crabs = new Map<Slot, TransformNode>();
  private wave: TransformNode | null = null;
  private warning: TransformNode | null = null;

  constructor() {
    super(INFO, 'krebs', KrebsLogic, KrebsBot);
  }

  protected async build(stage: MinigameStage, logic: KrebsLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', BEACH, {
      position: { x: 0, y: 13.5, z: -13.5 },
      target: { x: 0, y: 0, z: -0.3 },
    });
    await buildArena(stage, BEACH, { ort: 'teich', kulisse: true });
    buildProp(stage, 'sandboden', SAND, 0);
    for (const [key, x, z] of [
      [0, -1, 3],
      [1, -1, -3],
      [2, 1, 3],
      [3, 1, -3],
    ] as const) {
      buildProp(stage, 'sandburg', CASTLE, key, { x: x * (R.goalX + 1.3), z });
    }
    for (const [n, { x, z }] of logic.rocks.entries()) {
      buildProp(stage, 'strandstein', ROCK, n, { x, z, turn: n * 2 });
    }
    this.wave = buildProp(stage, 'welle', WAVE, 0, { hidden: true });
    this.warning = buildProp(stage, 'wellenwarnung', WARNING, 0, { hidden: true });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.crabs.set(slot, buildProp(stage, 'krebs', CRAB, slot, { slotColor }));
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.95 });
      figure.root.scaling.scaleInPlace(SMALL);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KrebsLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: KrebsLogic) {
    const me = logic.crab(slot);
    if (!me) return undefined;
    if (logic.clock.time < me.washUntil) return me.digging ? 'eingegraben' : 'weggespült';
    if (logic.wave && logic.clock.time < logic.wave.at) return 'Welle!';
    return logic.way(me) === 1 ? 'nach rechts' : 'nach links';
  }

  protected onEvent(event: KrebsEvent, fx: Sdk.MinigameFx, logic: KrebsLogic): void {
    if ('wave' in event) {
      if (event.type === 'warn') fx.sound('buzz', { volume: 0.4 });
      else fx.sound('splash', { volume: 0.8, pitch: 0.7 });
      return;
    }
    const me = logic.crab(event.slot);
    const at = { x: me?.x ?? 0, y: 0.6, z: me?.z ?? 0 };
    switch (event.type) {
      case 'washed':
        fx.sound('fall', { volume: 0.4 });
        fx.burst('splash', at);
        return;
      case 'dug':
        fx.sound('pop', { volume: 0.4 });
        fx.burst('dust', at);
        return;
      case 'castle':
        fx.sound('score', { volume: 0.6 });
        fx.burst('sparkle', { ...at, y: 1.2 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: KrebsLogic): void {
    const now = logic.clock.time;
    const { wave } = logic;
    const front = logic.frontAt();
    const rolls = wave !== null && front !== null && !this.over;
    this.wave?.setEnabled(rolls);
    if (this.wave && rolls) {
      this.wave.position.x = front;
      this.wave.rotation.y = wave.way === 1 ? 0 : Math.PI;
    }
    const warns = wave !== null && front === null && !this.over;
    this.warning?.setEnabled(warns);
    if (this.warning && warns) {
      const swell = (R.wave.warnS - (wave.at - now)) / R.wave.warnS;
      this.warning.position.x = wave.way * (-R.halfX - 0.4 + Math.sin(now * 14) * 0.18);
      this.warning.rotation.y = wave.way === 1 ? 0 : Math.PI;
      this.warning.scaling.setAll(0.7 + swell * 0.4);
      this.warning.scaling.z = 1;
    }
    for (const crab of logic.crabs) this.syncOne(crab, logic, dt);
  }

  private syncOne(crab: Crab, logic: KrebsLogic, dt: number): void {
    const { heading, slot, x, z } = crab;
    const node = this.crabs.get(slot);
    const figure = this.figures.get(slot);
    if (!node || !figure) return;
    const now = logic.clock.time;
    const washed = now < crab.washUntil && !crab.digging && !this.over;
    const danger = logic.wave !== null && !this.over;
    const sunk = crab.digging && danger ? -0.3 : 0;
    const run = Math.hypot(crab.vx, crab.vz) > 0.5;
    const y = sunk + (run ? Math.abs(Math.sin(now * 16)) * 0.08 : 0);
    node.position.set(x, y, z);
    node.rotation.y = heading + (washed ? Math.sin(now * 20) * 0.5 : 0);
    figure.place(x, z, heading, y + 0.62);
    figure.show({ stunned: washed, moving: false }, dt, this.over);
  }
}

export const krebsgang: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Krebsgang(),
};
