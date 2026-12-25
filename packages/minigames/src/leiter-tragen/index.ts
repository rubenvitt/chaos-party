/**
 * Leiter tragen (MG-179) – Ansicht: Dachboden von oben voller Kisten, zwei Lampen sind kaputt. Unter
 * der Lampe wächst ein Kreis in der Farbe des Teams, bis sie wieder leuchtet.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, rodAngle, rodPoint } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  compactPool,
  createCamera,
  type MinigameStage,
  type NodePool,
  PairMinigame,
  type PropPart,
  sideColor,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LadderBot } from './bot.ts';
import { LEITER_TRAGEN_INFO as INFO } from './info.ts';
import { LADDER_RULES as R, LadderLogic, type LadderEvent } from './logic.ts';

const ATTIC = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;
const HAND_Y = 1;

const CRATE: readonly PropPart[] = [
  ['box', [2, 0.9, 1.5], '#a8784a', [0, 0.45, 0], MATT],
  ['box', [2.06, 0.16, 1.56], '#7a5230', [0, 0.84, 0], MATT],
  ['box', [2.06, 0.14, 1.56], '#7a5230', [0, 0.1, 0], MATT],
  ['box', [0.18, 0.94, 1.54], '#8f6138', [-0.6, 0.46, 0], MATT],
  ['box', [0.18, 0.94, 1.54], '#8f6138', [0.6, 0.46, 0], MATT],
];
/** Leiter entlang z. */
const ladder = (color: string): readonly PropPart[] => [
  ['box', [0.11, 0.11, R.length + 0.5], color, [-0.27, 0, 0], LACK],
  ['box', [0.11, 0.11, R.length + 0.5], color, [0.27, 0, 0], LACK],
  ...Array.from({ length: 6 }, (_, n): PropPart => {
    return ['box', [0.5, 0.08, 0.1], '#ffe9b8', [0, 0, (n - 2.5) * 0.47], MATT];
  }),
];
const WHEEL: readonly PropPart[] = [
  ['cyl', [0.5, 0.5, 0.16], '#2b3142', [0, 0.25, 0], { ...LACK, rot: [0, 0, Math.PI / 2] }],
  ['box', [0.12, 0.75, 0.12], '#8a5a3c', [0, 0.62, 0], MATT],
];
/** Kaputte Lampe: Ring am Boden, darüber die dunkle Birne. */
const LAMP: readonly PropPart[] = [
  ['disc', [1.5], '#ffe14d', [0, 0.03, 0], { alpha: 0.55, detail: 32, emissive: 0.5 }],
  ['ring', [1.5, 0.1], '#ff7a1a', [0, 0.05, 0], { emissive: 0.7, detail: 32 }],
  ['cyl', [0.18, 0.62, 0.32], '#4a5568', [0, 2.35, 0.1], LACK],
  ['ball', [0.36], '#8b93a5', [0, 2.12, 0.1], LACK],
];
const PROGRESS: readonly PropPart[] = [
  ['disc', [1.5], '#ffffff', [0, 0, 0], { emissive: 0.6, detail: 32 }],
];

class LeiterTragen extends PairMinigame<LadderLogic, LadderEvent> {
  private ladders: readonly TransformNode[] = [];
  private wheels: readonly TransformNode[] = [];
  private lamps: NodePool<TransformNode> | null = null;
  private progress: readonly NodePool<TransformNode>[] = [];

  constructor() {
    super(INFO, 'leiter', LadderLogic, LadderBot);
  }

  protected async build(stage: MinigameStage, logic: LadderLogic) {
    createCamera(stage, 'draufsicht', ATTIC, { zoom: 0.8 });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true });
    const crates = await compactPool(stage, 'kiste', CRATE, R.crates.length);
    for (const [index, { x, z }] of R.crates.entries()) crates.acquire(index).position.set(x, 0, z);
    this.ladders = ([0, 1] as const).map((side) =>
      buildProp(stage, 'leiter', ladder(sideColor(side)), side, { compact: true }),
    );
    this.wheels = [0, 1].map((side) =>
      buildProp(stage, 'rolle', WHEEL, side, { compact: true, hidden: true }),
    );
    this.lamps = await compactPool(stage, 'lampe', LAMP, R.lamps);
    const pools: NodePool<TransformNode>[] = [];
    for (const side of [0, 1] as const) {
      const parts = PROGRESS.map(([shape, size, , at, look]): PropPart => {
        return [shape, size, sideColor(side), at ?? [], look ?? {}];
      });
      pools.push(await compactPool(stage, 'fortschritt', parts, R.lamps));
      const x = (side === 0 ? -1 : 1) * (R.halfX - 0.8);
      buildEmblem(stage, side, { x, y: 0.03, z: -R.halfZ + 0.8, scale: 0.6 });
    }
    this.progress = pools;
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: LadderLogic) {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: LadderLogic) {
    return logic.ladders[logic.sideOf(slot)].stuck ? 'hängt fest' : undefined;
  }

  protected onEvent(event: LadderEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'fixed': {
        fx.sound('score');
        fx.burst('sparkle', { x: event.lamp.x, y: 1.8, z: event.lamp.z }, '#ffe14d');
        fx.burst('confetti', { x: event.lamp.x, y: 1.4, z: event.lamp.z }, sideColor(event.side));
        return;
      }
      case 'lamp': {
        fx.sound('pop', { pitch: 0.7 });
        return;
      }
      case 'work': {
        fx.sound('tick', { volume: 0.5 });
        return;
      }
      case 'clash': {
        fx.sound('hit', { volume: 0.7 });
        fx.burst('impact', { ...event.at, y: HAND_Y });
        fx.shake(0.1);
        return;
      }
      case 'knock': {
        fx.sound('bump', { volume: 0.25 });
      }
    }
  }

  protected sync(dt: number, logic: LadderLogic): void {
    this.lamps?.recycle();
    for (const pool of this.progress) pool.recycle();
    for (const { id, work, x, z } of logic.lamps) {
      this.lamps?.acquire(id).position.set(x, 0, z);
      for (const [side, pool] of this.progress.entries()) {
        const share = Math.min(1, work[side as 0 | 1] / R.fixS);
        if (share <= 0.02) continue;
        const node = pool.acquire(id);
        node.position.set(x, 0.08 + side * 0.01, z);
        node.scaling.setAll(share);
      }
    }
    this.lamps?.sweep();
    for (const pool of this.progress) pool.sweep();
    for (const { rod, side } of logic.ladders) {
      const node = this.ladders[side];
      const middle = rodPoint(rod, 0.5);
      node?.position.set(middle.x, HAND_Y, middle.z);
      if (node) node.rotation.y = rodAngle(rod);
      const alone = logic.crews[side].length === 1;
      const wheel = this.wheels[side];
      wheel?.setEnabled(alone);
      wheel?.position.set(rod.b.x, 0, rod.b.z);
      if (wheel) wheel.rotation.y = rodAngle(rod);
      for (const slot of logic.crews[side]) {
        const at = rod[logic.endOf(slot)];
        const heading = Math.atan2(middle.x - at.x, middle.z - at.z);
        const { x, y } = logic.stickOf(slot);
        const moving = Math.hypot(x, y) > 0.15;
        this.pose(slot, { x: at.x, z: at.z, heading }, { stunned: false, moving }, dt);
      }
    }
  }
}

export const leiterTragen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new LeiterTragen(),
};
