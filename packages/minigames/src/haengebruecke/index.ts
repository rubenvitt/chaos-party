/**
 * Hängebrücke (MG-226) – Ansicht von der Seite: Die Brücke hängt an vier Seilen über der Schlucht
 * und schwingt nach links und rechts. Unter ihr steht ein Pfosten genau in der Mitte: Wenn der
 * Zeiger der Brücke daran vorbeischwingt, ist der Moment zum Lehnen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  CoopMinigame,
  createCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
  spanBetween,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BridgeBot } from './bot.ts';
import { HAENGEBRUECKE_INFO as INFO } from './info.ts';
import { against, BRIDGE_RULES as R, BridgeLogic, type BridgeEvent } from './logic.ts';

const GORGE = arenaLayout({ form: 'eckig', halfX: 8.6, halfZ: 2 });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
/** Höhe des Balkens, Länge der Seile, größte Auslenkung (Radiant) und halbe Brücke. */
const [BEAM, ROPE_M, MOST, HALF] = [6.9, 5.1, 0.42, 4.3];
const REST = BEAM - ROPE_M;

const FRAME: readonly PropPart[] = [
  ['box', [15, 0.34, 0.4], '#7a5230', [0, BEAM, 0.9], MATT],
  ['cyl', [0.4, 0.6, BEAM], '#7a5230', [-7.4, BEAM / 2, 0.9], MATT],
  ['cyl', [0.4, 0.6, BEAM], '#7a5230', [7.4, BEAM / 2, 0.9], MATT],
  ['ball', [3, 1.5, 1.6], '#4f9a3a', [-7.4, BEAM + 0.4, 1], MATT],
  ['ball', [3, 1.5, 1.6], '#4f9a3a', [7.4, BEAM + 0.4, 1], MATT],
];
const RIVER: readonly PropPart[] = [
  ['box', [17.6, 0.06, 4.4], '#38b6e8', [0, 0.04, 0], { ...LACK, emissive: 0.2 }],
];
const MIDDLE: readonly PropPart[] = [
  ['cyl', [0.24, 0.3, 0.95], '#ffffff', [0, 0.48, -0.9], LACK],
  ['ball', [0.46], '#e8392e', [0, 1.05, -0.9], { ...LACK, emissive: 0.4 }],
];
const HIT: readonly PropPart[] = [
  ['ball', [0.72], '#7dff8a', [0, 1.05, -0.9], { ...LACK, emissive: 0.9 }],
];
const DECK: readonly PropPart[] = [
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    const color = n % 2 ? '#c98b4f' : '#dba566';
    return ['box', [0.92, 0.16, 1.9], color, [(n - 4) * 0.96, -0.08, 0], MATT];
  }),
  ['cyl', [0.34, 0, 0.5], '#ffd43b', [0, -0.38, -0.85], { ...LACK, emissive: 0.5 }],
];
const ROPE: readonly PropPart[] = [['box', [0.09, 0.09, 1], '#f3e0b0', [0, 0, 0], MATT]];
const CART: readonly PropPart[] = [
  ['box', [1.5, 0.3, 0.8], '#e8574d', [0, 0.5, 0], LACK],
  ['box', [0.1, 0.6, 0.8], '#c94a40', [-0.75, 0.7, 0], LACK],
  ['box', [0.1, 0.6, 0.8], '#c94a40', [0.75, 0.7, 0], LACK],
  ['cyl', [0.5, 0.5, 0.12], '#2b2f4a', [-0.45, 0.25, -0.45], { ...MATT, rot: [Math.PI / 2] }],
  ['cyl', [0.5, 0.5, 0.12], '#2b2f4a', [0.45, 0.25, -0.45], { ...MATT, rot: [Math.PI / 2] }],
];
const MELON: readonly PropPart[] = [
  ['ball', [0.52, 0.46, 0.46], '#2f9e44', [0, 0.23, 0], LACK],
  ['ball', [0.54, 0.4, 0.16], '#8ce99a', [0, 0.23, -0.02], LACK],
];
/** Pfeil nach links (−x): dorthin lehnen. */
const POINTER: readonly PropPart[] = [
  ['box', [0.9, 0.22, 0.1], '#ffe14d', [0.2, 0, 0], { ...LACK, emissive: 0.7 }],
  [
    'box',
    [0.62, 0.22, 0.1],
    '#ffe14d',
    [-0.28, 0.17, 0],
    { ...LACK, emissive: 0.7, rot: [0, 0, 0.8] },
  ],
  [
    'box',
    [0.62, 0.22, 0.1],
    '#ffe14d',
    [-0.28, -0.17, 0],
    { ...LACK, emissive: 0.7, rot: [0, 0, -0.8] },
  ],
];

interface Fallen {
  readonly id: number;
  readonly x: number;
  readonly from: number;
}

class Haengebruecke extends CoopMinigame<BridgeLogic, BridgeEvent> {
  private readonly ropes: TransformNode[] = [];
  private carts: NodePool<TransformNode> | null = null;
  private melons: NodePool<TransformNode> | null = null;
  private deck: TransformNode | null = null;
  private hit: TransformNode | null = null;
  private pointer: TransformNode | null = null;
  private fallen: Fallen[] = [];
  private hitAt = -9;
  private serial = 0;
  private offset = 0;

  constructor() {
    super(INFO, 'bruecke', BridgeLogic, BridgeBot);
  }

  protected async build(stage: MinigameStage) {
    createCamera(stage, 'seite', GORGE, { zoom: 0.72, targetY: 3 });
    await buildArena(stage, GORGE, { ort: 'wald', kulisse: true });
    buildProp(stage, 'fluss', RIVER, 0);
    buildProp(stage, 'balken', FRAME, 0, { compact: true });
    buildProp(stage, 'mittelpfosten', MIDDLE, 0, { compact: true });
    this.hit = buildProp(stage, 'treffer', HIT, 0, { hidden: true });
    this.deck = buildProp(stage, 'bruecke', DECK, 0, { compact: true });
    this.pointer = buildProp(stage, 'lehnpfeil', POINTER, 0, { compact: true });
    for (let n = 0; n < 4; n++) this.ropes.push(buildProp(stage, 'brueckenseil', ROPE, n));
    this.carts = await compactPool(stage, 'karren', CART, 2);
    this.melons = await compactPool(stage, 'melone', MELON, 14);
    await this.addFigures(stage);
  }

  protected input(slot: Slot, input: MinigameInput, logic: BridgeLogic) {
    return input.type === 'press' ? logic.press(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: BridgeLogic) {
    const who = logic.crosser(slot);
    return who && logic.clock.time < who.dizzyUntil ? 'wackelt mit!' : undefined;
  }

  protected onEvent(event: BridgeEvent, fx: Sdk.MinigameFx, logic: BridgeLogic): void {
    switch (event.type) {
      case 'brake': {
        const perfect = event.grade === 'perfect';
        this.hitAt = logic.clock.time;
        fx.sound(perfect ? 'score' : 'pop', { pitch: 1 + event.points * 0.05 });
        if (perfect) fx.burst('sparkle', { x: this.offset, y: REST + 1, z: -0.8 }, '#ffe14d');
        return;
      }
      case 'rock': {
        fx.sound('bump', { volume: 0.5 });
        return;
      }
      case 'gust': {
        fx.sound('whoosh', { pitch: 0.7 });
        fx.burst('dust', { x: this.offset - 3, y: REST + 1, z: 0 });
        return;
      }
      case 'beat': {
        fx.sound('tick', { volume: 0.4 });
        return;
      }
      case 'spill': {
        this.fallen.push({
          id: this.serial++,
          x: this.offset + this.cartX(event.cart.from, logic),
          from: logic.clock.time,
        });
        fx.sound('fall', { volume: 0.5 });
        return;
      }
      case 'across': {
        if (event.cart.melons === 0) return;
        fx.sound('coin');
        fx.burst('confetti', { x: this.offset + HALF, y: REST + 1, z: 0 }, '#2f9e44');
      }
    }
  }

  private cartX(from: number, logic: BridgeLogic): number {
    return ((logic.clock.time - from) / R.cartS) * HALF * 2 - HALF;
  }

  protected sync(dt: number, logic: BridgeLogic): void {
    const now = logic.clock.time;
    const theta = logic.angle * MOST;
    const [x, y] = [Math.sin(theta) * ROPE_M, BEAM - Math.cos(theta) * ROPE_M];
    this.offset = x;
    this.deck?.position.set(x, y, 0);
    for (const [n, rope] of this.ropes.entries()) {
      const at = [-HALF, -HALF / 2.6, HALF / 2.6, HALF][n] ?? 0;
      spanBetween(rope, { x: at, y: BEAM, z: 0.9 }, { x: x + at, y, z: 0.9 });
    }
    this.hit?.setEnabled(now < this.hitAt + 0.16);
    // Zeigt vor jedem Durchgang, wohin man sich gleich lehnt.
    const next = against(logic.beat.count + 1) === 'a';
    this.pointer?.setEnabled(!this.over);
    this.pointer?.position.set(0, 0.62, -1.9);
    this.pointer?.rotation.set(0, 0, next ? 0 : Math.PI);
    const count = logic.crossers.length;
    for (const [n, who] of logic.crossers.entries()) {
      const stunned = now < who.dizzyUntil;
      const at = { x: x + (n - (count - 1) / 2) * 1.9, z: -0.45, y, heading: Math.PI };
      this.pose(who.slot, at, { stunned, moving: false }, dt);
      const share = Math.max(0, 1 - (now - who.leanAt) / 0.4);
      const root = this.figures.get(who.slot)?.root;
      if (root) root.rotation.z = this.over ? 0 : share * (who.lean === 'a' ? 0.5 : -0.5);
    }
    this.syncCarts(logic, now, x, y);
  }

  private syncCarts(logic: BridgeLogic, now: number, x: number, y: number): void {
    this.carts?.recycle();
    this.melons?.recycle();
    for (const { from, id, melons } of logic.carts) {
      const at = x + this.cartX(from, logic);
      this.carts?.acquire(id).position.set(at, y, 0.5);
      for (let n = 0; n < melons; n++) {
        const row = n < 3 ? (n - 1) * 0.46 : (n - 3.5) * 0.46;
        const up = n < 3 ? 0.62 : 1;
        this.melons?.acquire(id * 10 + n).position.set(at + row, y + up, 0.5);
      }
    }
    this.fallen = this.fallen.filter(({ from }) => now < from + 0.8);
    for (const melon of this.fallen) {
      const age = now - melon.from;
      const node = this.melons?.acquire(1000 + melon.id);
      node?.position.set(melon.x, Math.max(0, REST + 1 + age * 2 - age * age * 7), -1.2);
    }
    this.carts?.sweep();
    this.melons?.sweep();
  }
}

export const haengebruecke: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Haengebruecke(),
};
