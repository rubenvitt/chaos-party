/**
 * Kanu-Paddel (MG-039) – Ansicht: Verfolgerkamera hinter vier Kanus. Die Kanus bleiben im Bild, der
 * Teich zieht an ihnen vorbei: Strudel, Schilf und Bojen kommen aus einem Vorrat und wandern mit
 * der Fahrt nach hinten.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type KitCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KanuBot } from './bot.ts';
import { KANU_PADDEL_INFO as INFO } from './info.ts';
import { KANU_RULES as R, KanuLogic, type KanuEvent, type Canoe } from './logic.ts';

const LAKE = arenaLayout({ form: 'eckig', halfX: 6.2, halfZ: 8 });
/** Abstand der Bahnmitten und wie weit Kanus und Dinge vor und hinter der Bildmitte liegen. */
const LANE = 3;
const REACH = 8.5;
const AHEAD = 1.6;
const WATER = '#3b8fd1';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const POND: readonly PropPart[] = [
  ['box', [13.4, 0.1, 17.4], WATER, [0, 0.03, 0], { finish: 'glanz' }],
];
const CANOE: readonly PropPart[] = [
  ['ball', [1, 0.7, 2.7], SLOT_COLOR, [0, 0.22, 0], LACK],
  ['box', [0.6, 0.12, 1.6], '#6b4428', [0, 0.52, 0], MATT],
  ['ball', [0.26], '#ffffff', [0, 0.45, 1.25], LACK],
];
/** Paddel, quer vor der Figur; taucht links oder rechts ein. */
const PADDLE: readonly PropPart[] = [
  ['cyl', [0.08, 0.08, 1.9], '#c98b4f', [0, 0, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  ['ball', [0.5, 0.1, 0.32], SLOT_COLOR, [-1.05, 0, 0], LACK],
  ['ball', [0.5, 0.1, 0.32], SLOT_COLOR, [1.05, 0, 0], LACK],
];
const WHIRL: readonly PropPart[] = [
  ['disc', [2.7], '#1f5f9e', [0, 0.1, 0], { detail: 28 }],
  ['ring', [2.3, 0.14], '#bfe6ff', [0, 0.1, 0], { detail: 28, emissive: 0.3 }],
  ['ring', [1.3, 0.14], '#ffffff', [0, 0.11, 0], { detail: 22, emissive: 0.3 }],
  // Vier Schaumkugeln, damit man die Drehrichtung sieht.
  ...[0, 1, 2, 3].map((n): PropPart => {
    const a = (n / 4) * Math.PI * 2;
    const at = [Math.cos(a) * 1.15, 0.16, Math.sin(a) * 1.15];
    return ['ball', [0.34 - n * 0.06], '#ffffff', at, { ...MATT, detail: 8 }];
  }),
];
/** Schilfbüschel zwischen den Bahnen. */
const REED: readonly PropPart[] = [
  ...[-0.12, 0.03, 0.15].map((x, n): PropPart => {
    return ['cyl', [0.06, 0.09, 0.7 + n * 0.16], '#7a9a3a', [x, 0.4, n * 0.12 - 0.1], MATT];
  }),
  ['cyl', [0.15, 0.15, 0.3], '#7a4a24', [0.03, 0.86, 0], MATT],
];
const GOAL: readonly PropPart[] = [
  ['box', [12.6, 0.7, 0.16], '#ffffff', [0, 3.2, 0], LACK],
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    return ['box', [0.7, 0.35, 0.18], '#1d1410', [(n - 4) * 1.4, 3.2 + (n % 2 ? 0.17 : -0.17), 0]];
  }),
  ['cyl', [0.2, 0.24, 3.3], '#e0233d', [-6.2, 1.6, 0], LACK],
  ['cyl', [0.2, 0.24, 3.3], '#e0233d', [6.2, 1.6, 0], LACK],
];
const REED_GAP = 4;

class KanuPaddel extends KitMinigame<KanuLogic, KanuEvent> {
  private view: KitCamera | null = null;
  private pools: Record<'whirl' | 'reed', NodePool<TransformNode>> | null = null;
  private goal: TransformNode | null = null;
  private readonly boats = new Map<Slot, { canoe: TransformNode; paddle: TransformNode }>();
  private readonly shown = { whirl: new Set<number>(), reed: new Set<number>() };
  /** Wohin die Kamera schaut (m auf der Strecke), weich nachgeführt. */
  private anchor = 0;

  constructor() {
    super(INFO, 'kanu', KanuLogic, KanuBot);
  }

  protected async build(stage: MinigameStage, _logic: KanuLogic, ctx: Sdk.MinigameContext) {
    this.view = createCamera(stage, 'verfolger', LAKE, { zoom: 0.95, targetY: 0.6 });
    await buildArena(stage, LAKE, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('teich'), POND, 'teich', 0);
    await stage.pace();
    this.goal = buildProp(stage, 'zielbogen', GOAL, 0, { hidden: true });
    this.pools = {
      whirl: await propPool(stage, 'strudel', WHIRL, ctx.players.length * 2),
      reed: await propPool(stage, 'schilfbueschel', REED, 10),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.boats.set(slot, {
        canoe: buildProp(stage, 'kanu', CANOE, slot, { slotColor }),
        paddle: buildProp(stage, 'paddel', PADDLE, slot, { slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  private lane(index: number, logic: KanuLogic): number {
    return (index - (logic.canoes.length - 1) / 2) * LANE;
  }

  protected input(slot: Slot, input: MinigameInput, logic: KanuLogic): KanuEvent | null {
    return input.type === 'press' ? logic.paddle(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: KanuLogic) {
    const canoe = logic.canoe(slot);
    if (!canoe) return undefined;
    if (logic.poolOf(canoe)) return 'Strudel!';
    return canoe.flow >= 0.8 ? 'im Fluss' : undefined;
  }

  protected onEvent(event: KanuEvent, fx: Sdk.MinigameFx): void {
    const at = this.boats.get(event.canoe.slot)?.canoe.position;
    const spot = { x: at?.x ?? 0, y: 0.4, z: at?.z ?? 0 };
    switch (event.type) {
      case 'stroke': {
        const { blade, flow } = event.canoe;
        const side = { ...spot, x: spot.x + (blade === 'a' ? -0.9 : 0.9) };
        fx.sound(event.splash ? 'splash' : 'whoosh', {
          volume: event.splash ? 0.3 : 0.2,
          pitch: 1 + flow * 0.4,
        });
        if (event.splash || flow >= 0.8) fx.burst('splash', side, '#dff4ff');
        return;
      }
      case 'whirl': {
        fx.sound('buzz', { volume: 0.25, pitch: 0.6 });
        return;
      }
      case 'bank': {
        fx.sound('bump', { volume: 0.5 });
        fx.burst('dust', spot, '#7a9a3a');
        return;
      }
      case 'finish': {
        fx.sound('cheer');
        fx.burst('confetti', { ...spot, y: 2 });
      }
    }
  }

  protected sync(dt: number, logic: KanuLogic): void {
    const lengths = logic.canoes.map((canoe) => canoe.distance);
    // Mitte zwischen der Führung und dem Feld, damit vorn Platz zum Schauen bleibt.
    const goal = (Math.max(...lengths) + lengths.reduce((a, b) => a + b, 0) / lengths.length) / 2;
    this.anchor += (goal + AHEAD - this.anchor) * (this.ctx?.testMode ? 1 : Math.min(1, dt * 4));
    for (const [index, canoe] of logic.canoes.entries()) this.syncCanoe(canoe, index, logic, dt);
    this.syncWater(logic);
    const finish = R.course - this.anchor;
    this.goal?.setEnabled(finish < REACH);
    this.goal?.position.set(0, 0, finish);
    this.view?.follow(
      [
        { x: -3, z: 0.6 },
        { x: 3, z: 0.6 },
      ],
      dt,
    );
  }

  private syncCanoe(canoe: Canoe, index: number, logic: KanuLogic, dt: number): void {
    const now = logic.clock.time;
    const x = this.lane(index, logic) + canoe.side;
    const z = Math.max(-4.4, Math.min(7, canoe.distance - this.anchor));
    const boat = this.boats.get(canoe.slot);
    const stroke = Math.max(0, 1 - (now - canoe.strokeAt) / 0.28);
    const side = canoe.blade === 'a' ? -1 : 1;
    const bob = Math.sin(now * 2.6 + index) * 0.03;
    boat?.canoe.position.set(x, 0.06 + bob, z);
    boat?.canoe.rotation.set(0, canoe.heading, -side * stroke * 0.1);
    boat?.paddle.position.set(x, 1.15, z + 0.45 + stroke * 0.25);
    boat?.paddle.rotation.set(0, canoe.heading, -side * (0.12 + stroke * 0.6));
    const figure = this.figures.get(canoe.slot);
    // Ein Stück eingesunken: Die Figur sitzt im Kanu.
    figure?.place(x, z - 0.1, canoe.heading, 0.22 + bob);
    figure?.show({ stunned: now < canoe.lockedUntil, moving: false }, dt, this.over);
  }

  private syncWater(logic: KanuLogic): void {
    const live = { whirl: new Set<number>(), reed: new Set<number>() };
    const place = (kind: 'whirl' | 'reed', key: number, x: number, at: number) => {
      const z = at - this.anchor;
      if (Math.abs(z) > REACH) return undefined;
      live[kind].add(key);
      this.shown[kind].add(key);
      const node = this.pools?.[kind].acquire(key);
      node?.position.set(x, 0, z);
      return node;
    };
    const lanes = logic.canoes.length;
    for (const [n, pool] of logic.whirlpools.entries()) {
      for (let lane = 0; lane < lanes; lane++) {
        const node = place('whirl', n * 4 + lane, this.lane(lane, logic), pool.at);
        if (node) node.rotation.y = pool.spin * logic.clock.time * 3.2;
        node?.scaling.setAll(0.55 + pool.power * 0.45);
      }
    }
    // Schilf steht alle paar Meter abwechselnd an einer der Bahngrenzen.
    const first = Math.ceil((this.anchor - REACH) / REED_GAP);
    for (let n = first; n * REED_GAP < this.anchor + REACH; n++) {
      for (const edge of [n & 1, (n & 1) + 2, 4]) {
        if (edge > lanes) continue;
        place('reed', n * 5 + edge + 100, this.lane(edge, logic) - LANE / 2, n * REED_GAP);
      }
    }
    for (const kind of ['whirl', 'reed'] as const) {
      for (const key of this.shown[kind]) {
        if (live[kind].has(key)) continue;
        this.pools?.[kind].release(key);
        this.shown[kind].delete(key);
      }
    }
  }
}

export const kanuPaddel: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KanuPaddel(),
};
