/**
 * Bretter-Brücke (MG-176) – Ansicht: Insel im Teich, links und rechts wächst je eine Brücke. Getragene
 * Bretter schweben auf Händehöhe, geschleifte hängen hinten herunter.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving, rodAngle, rodPoint, type Side } from '@chaos-party/minigame-kit';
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
import { PlankBot } from './bot.ts';
import { BRETTER_BRUECKE_INFO as INFO } from './info.ts';
import { PLANK_RULES as R, PlankLogic, type PlankEvent } from './logic.ts';

const TOP = 0.5;
const ISLE = arenaLayout({ form: 'insel', halfX: R.halfX, halfZ: R.halfZ, height: TOP });
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
/** Ein Stück der Brücke ist so breit; die Brücke führt von der Insel weg. */
const PIECE = 0.62;

/** Brett entlang z; lange sind dunkler und haben zwei Bänder. */
const plank = (length: number, long: boolean): readonly PropPart[] => [
  ['box', [0.62, 0.13, length], long ? '#a8653a' : '#e2ad6a', [0, 0, 0], MATT],
  ['box', [0.05, 0.02, length * 0.96], long ? '#8a4f2b' : '#c98f4c', [0.12, 0.07, 0], MATT],
  ...(long ? [-0.35, 0.35] : [0]).map((at): PropPart => {
    return ['box', [0.66, 0.16, 0.14], '#e8574d', [0, 0, at * length], LACK];
  }),
  ...[-1, 1].map((end): PropPart => {
    return ['ball', [0.2], '#ffd43b', [0, 0.08, end * (length / 2 - 0.12)], LACK];
  }),
];
const LAID: readonly PropPart[] = [
  ['box', [PIECE - 0.07, 0.12, 1.5], '#d99a58', [0, 0, 0], MATT],
  ['box', [PIECE, 0.1, 0.12], '#8a5228', [0, -0.09, 0.55], MATT],
  ['box', [PIECE, 0.1, 0.12], '#8a5228', [0, -0.09, -0.55], MATT],
];
/** Steg mit zwei Fahnen, nach außen (+x). */
const jetty = (color: string): readonly PropPart[] => [
  ['box', [1, 0.08, 2.3], '#8a5a3c', [0, 0.03, 0], MATT],
  ...[-1.15, 1.15].flatMap((z): PropPart[] => [
    ['cyl', [0.1, 0.12, 1.5], '#7a5230', [0.4, 0.75, z], MATT],
    ['box', [0.5, 0.34, 0.05], color, [0.16, 1.3, z], LACK],
  ]),
];
/** Der Teich rund um die Insel. */
const POND: readonly PropPart[] = [
  ['cyl', [24, 24, 0.06], '#4db6e6', [0, 0, 0], { ...LACK, detail: 48, scale: [1, 1, 0.52] }],
  ['cyl', [20, 20, 0.06], '#6cc8f0', [0, 0.02, 0], { ...LACK, detail: 48, scale: [1, 1, 0.52] }],
];
const SHORE: readonly PropPart[] = [
  ['cyl', [2.6, 3, 0.5], '#7ccf8a', [0, 0.2, 0], MATT],
  ['ball', [0.9, 0.7, 0.9], '#4f9a3a', [0.4, 0.7, 0.7], MATT],
];

class BretterBruecke extends PairMinigame<PlankLogic, PlankEvent> {
  private planks: readonly NodePool<TransformNode>[] = [];
  private laid: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'bruecke', PlankLogic, PlankBot);
  }

  protected async build(stage: MinigameStage, logic: PlankLogic) {
    createCamera(stage, 'schraeg', ISLE, { zoom: 0.92, targetY: 0.2 });
    await buildArena(stage, ISLE, { ort: 'teich', kulisse: true });
    buildProp(stage, 'teich', POND, 0, { y: 0.03, compact: true });
    const pools: NodePool<TransformNode>[] = [];
    for (const [index, { length }] of R.kinds.entries()) {
      const parts = plank(length, index === 1);
      pools.push(await compactPool(stage, index === 1 ? 'langbrett' : 'brett', parts, R.planks));
    }
    this.planks = pools;
    this.laid = await compactPool(stage, 'brueckenstueck', LAID, R.units * 2);
    for (const side of [0, 1] as const) {
      const out = side === 0 ? -1 : 1;
      const at = { x: out * (R.halfX - 0.5), y: TOP, turn: side === 0 ? Math.PI : 0 };
      buildProp(stage, 'steg', jetty(sideColor(side)), side, { ...at, compact: true });
      buildEmblem(stage, side, { x: out * (R.jetty - 1.4), y: TOP + 0.05, z: 0, scale: 0.8 });
      const far = out * (R.halfX + R.units * PIECE + 1.4);
      buildProp(stage, 'ufer', SHORE, side, { x: far, y: -0.2, compact: true });
    }
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: PlankLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    if (input.type === 'pick' || input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: PlankLogic) {
    const held = logic.held(slot);
    if (!held) return undefined;
    const both = held.hands.a !== null && held.hands.b !== null;
    return both ? 'trägt' : 'schleift';
  }

  protected onEvent(event: PlankEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'grab': {
        fx.sound('tick', { pitch: 0.8 });
        return;
      }
      case 'drop': {
        fx.sound('bump', { volume: 0.3 });
        fx.burst('dust', { ...event.at, y: TOP + 0.2 });
        return;
      }
      case 'lay':
      case 'bridge': {
        const x = (event.side === 0 ? -1 : 1) * (R.halfX + 1);
        const done = event.type === 'bridge';
        fx.sound(done ? 'cheer' : 'score');
        fx.burst(done ? 'confetti' : 'splash', { x, y: TOP + 0.6, z: 0 }, sideColor(event.side));
        if (done) fx.shake(0.2);
      }
    }
  }

  protected sync(dt: number, logic: PlankLogic): void {
    const now = logic.clock.time;
    for (const pool of this.planks) pool.recycle();
    for (const { hands, id, kind, rod } of logic.planks) {
      const node = this.planks[kind]?.acquire(id);
      if (!node) continue;
      const { x, z } = rodPoint(rod, 0.5);
      const [a, b] = [hands.a === null ? 0 : 1, hands.b === null ? 0 : 1];
      node.position.set(x, TOP + 0.12 + (a + b) * 0.36, z);
      node.rotation.set(((a - b) * 0.72) / rod.length, rodAngle(rod), 0);
    }
    for (const pool of this.planks) pool.sweep();
    this.laid?.recycle();
    for (const side of [0, 1] as const) this.bridge(side, logic, now);
    this.laid?.sweep();
    for (const who of logic.porters) {
      const state = { stunned: false, moving: isMoving(who) };
      this.pose(who.slot, { ...who, y: TOP }, state, dt);
    }
  }

  private bridge(side: Side, logic: PlankLogic, now: number): void {
    const units = logic.bridges[side].reduce<number>((sum, kind) => sum + R.kinds[kind].units, 0);
    const out = side === 0 ? -1 : 1;
    for (let n = 0; n < Math.min(units, R.units); n++) {
      const x = out * (R.halfX + (n + 0.5) * PIECE);
      const bob = Math.sin(now * 2 + n) * 0.03;
      this.laid?.acquire(side * 100 + n).position.set(x, TOP - 0.05 + bob, 0);
    }
  }
}

export const bretterBruecke: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BretterBruecke(),
};
