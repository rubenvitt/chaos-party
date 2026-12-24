/**
 * Steinmännchen (MG-072) – Ansicht: vier Türme am Teich, genau von der Seite. Über jedem flattert
 * eine Krähe mit dem nächsten Stein. Das Fähnchen steht auf der Spitze, der Windsack zeigt, wohin
 * es gleich weht.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, stackTop } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
  TumbleView,
  WindView,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SteinBot } from './bot.ts';
import { STEINMAENNCHEN_INFO as INFO } from './info.ts';
import { STEIN_RULES as R, SteinLogic, stoneSize, type Cairn, type SteinEvent } from './logic.ts';

const SHORE = arenaLayout({ form: 'eckig', halfX: 7.4, halfZ: 2 });
const LANE = 3.6;
/** Welt je Längeneinheit der Logik. */
const SCALE = 0.8;
const MATT = { finish: 'matt', detail: 22 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const STONES = ['#8d99a6', '#b98f6a', '#7fa08a', '#c7b8a0'] as const;

/** Stein mit Breite und Höhe 1, Ursprung ist die Unterkante. */
const stone = (color: string): readonly PropPart[] => [
  ['cyl', [1, 0.82, 0.3], color, [0, 0.15, 0], MATT],
  ['cyl', [1, 1, 0.4], color, [0, 0.5, 0], MATT],
  ['cyl', [0.82, 1, 0.3], color, [0, 0.85, 0], MATT],
];
const ROCK: readonly PropPart[] = [
  ['cyl', [R.rock.w * SCALE, R.rock.w * 0.95, R.rock.h * SCALE], '#6d7680', [0, 0.12, 0], MATT],
  ['ring', [R.rock.w * SCALE, 0.1], SLOT_COLOR, [0, 0.05, 0], { ...LACK, detail: 28 }],
];
const CROW: readonly PropPart[] = [
  ['ball', [0.5, 0.55, 0.62], '#2f3440', [0, 0.25, 0], LACK],
  ['ball', [0.38], '#2f3440', [0, 0.62, -0.18], LACK],
  ['cyl', [0, 0.16, 0.3], '#ffb52e', [0, 0.6, -0.5], { ...LACK, rot: [-Math.PI / 2] }],
  ['ball', [0.1], '#ffffff', [-0.1, 0.7, -0.34], LACK],
  ['ball', [0.1], '#ffffff', [0.1, 0.7, -0.34], LACK],
  ['cyl', [0.07, 0.07, 0.3], '#ffb52e', [0, -0.12, 0], LACK],
];
const WING: readonly PropPart[] = [
  ['ball', [0.85, 0.1, 0.42], '#454c5c', [0.42, 0, 0], LACK],
  ['ball', [0.3, 0.12, 0.3], SLOT_COLOR, [0.78, 0, 0], LACK],
];
const FLAG: readonly PropPart[] = [
  ['cyl', [0.06, 0.06, 0.7], '#ffffff', [0, 0.35, 0], { ...MATT, detail: 8 }],
  ['box', [0.46, 0.28, 0.05], SLOT_COLOR, [0.24, 0.55, 0], LACK],
];

interface Site extends Record<'crow' | 'flag', TransformNode> {
  readonly x: number;
  readonly wings: readonly [TransformNode, TransformNode];
}

/** Schlüssel eines Steins im Vorrat: Platz und Nummer. */
const keyOf = (id: number) => id;
/** Getragene Steine bekommen eigene Schlüssel je Platz. */
const heldKey = (slot: Slot) => -slot;

class Steinmaennchen extends KitMinigame<SteinLogic, SteinEvent> {
  private readonly sites = new Map<Slot, Site>();
  private pools: NodePool<TransformNode>[] = [];
  private wind: WindView | null = null;
  private readonly tumbles = new TumbleView();
  /** Steine, die gerade noch purzeln: gehören so lange nicht in den Vorrat zurück. */
  private readonly tumbling = new Set<number>();

  constructor() {
    super(INFO, 'steine', SteinLogic, SteinBot);
  }

  protected async build(stage: MinigameStage, _logic: SteinLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', SHORE, { zoom: 0.82, targetY: 3.7 });
    await buildArena(stage, SHORE, { ort: 'teich', kulisse: true });
    this.wind = new WindView(stage, {
      halfX: 8,
      streaks: [2.2, 4.1, 5.9].map((y, n) => ({ y, z: 1.2 - n * 0.5 })),
      socks: [{ x: 0, z: 1.8 }],
    });
    for (const color of STONES) {
      this.pools.push(await propPool(stage, 'turmstein', stone(color), ctx.players.length * 5));
    }
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'turmfels', ROCK, slot, { x, slotColor });
      const crow = buildProp(stage, 'kraehe', CROW, slot, { x });
      const wing = (side: 1 | -1) => {
        const key = `${String(slot)}${side > 0 ? 'r' : 'l'}`;
        const node = buildProp(stage, 'fluegel', WING, key, { parent: crow, y: 0.35, slotColor });
        node.scaling.x = side;
        return node;
      };
      const flag = buildProp(stage, 'turmfahne', FLAG, slot, { x, slotColor });
      this.sites.set(slot, { x, crow, flag, wings: [wing(1), wing(-1)] });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SteinLogic): SteinEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.drop(slot) : logic.turn(slot);
  }

  protected override status(slot: Slot, logic: SteinLogic) {
    const cairn = logic.cairn(slot);
    if (!cairn?.held) return undefined;
    return cairn.held.upright ? 'hochkant' : 'flach';
  }

  protected override banner({ nextWind }: SteinLogic) {
    if (nextWind === null) return undefined;
    return nextWind > 0 ? 'Gleich weht es nach rechts!' : 'Gleich weht es nach links!';
  }

  protected onEvent(event: SteinEvent, fx: Sdk.MinigameFx, logic: SteinLogic): void {
    if (!('slot' in event)) {
      fx.sound('whoosh', { volume: event.type === 'warn' ? 0.25 : 0.6, pitch: 0.8 });
      return;
    }
    const site = this.sites.get(event.slot);
    const at = { x: site?.x ?? 0, y: event.y * SCALE + 0.2, z: -0.4 };
    switch (event.type) {
      case 'turn': {
        fx.sound('tick', { volume: 0.4 });
        return;
      }
      case 'drop': {
        fx.sound('pop', { volume: 0.4, pitch: 0.7 });
        return;
      }
      case 'land': {
        fx.sound('hit', { volume: 0.5, pitch: 0.7 + event.y * 0.06 });
        fx.burst('dust', at, '#d8cdb8');
        return;
      }
      case 'miss': {
        fx.sound('splash', { volume: 0.5 });
        fx.burst('dust', at);
        return;
      }
      case 'topple': {
        fx.sound('fall');
        fx.shake(0.12);
        for (const { side, stone: item } of event.fallen) {
          const pool = this.pools[item.look];
          const node = pool?.acquire(keyOf(item.id));
          if (!node || !pool) continue;
          this.set(node, at.x, item.x, item.y, item);
          this.tumbling.add(item.id);
          const done = () => {
            this.tumbling.delete(item.id);
            pool.release(keyOf(item.id));
          };
          this.tumbles.add({ node, side, done });
        }
        if (logic.finished) return;
        fx.burst('impact', at);
      }
    }
  }

  private set(
    node: TransformNode,
    middle: number,
    x: number,
    y: number,
    { w, h }: { w: number; h: number },
  ): void {
    node.position.set(middle + x * SCALE, y * SCALE, 0);
    node.scaling.set(w * SCALE, h * SCALE, Math.min(1.1, w) * SCALE);
  }

  protected sync(dt: number, logic: SteinLogic): void {
    const now = logic.clock.time;
    this.wind?.sync(logic.nextWind ?? logic.wind, now, dt);
    this.tumbles.step(dt);
    const live = STONES.map(() => new Set<number>(this.tumbling));
    for (const cairn of logic.cairns) this.syncOne(cairn, logic, live, dt);
    for (const [look, pool] of this.pools.entries()) {
      const keep = live[look] ?? new Set<number>();
      pool.retain(keep);
    }
  }

  private syncOne(cairn: Cairn, logic: SteinLogic, live: Set<number>[], dt: number): void {
    const site = this.sites.get(cairn.slot);
    if (!site) return;
    const now = logic.clock.time;
    const { crow, flag, wings, x } = site;
    const lay = (
      look: number,
      key: number,
      sx: number,
      y: number,
      size: { w: number; h: number },
    ) => {
      live[look]?.add(key);
      const node = this.pools[look]?.acquire(key);
      if (node) this.set(node, x, sx, y, size);
    };
    for (const item of cairn.stones) if (item.id > 0) lay(item.look, item.id, item.x, item.y, item);
    const { falling, held } = cairn;
    if (falling) lay(falling.look, falling.id, falling.x, falling.y, falling);
    const [cx, cy] = [logic.crowX(cairn), logic.crowY(cairn)];
    // Ohne Stein fliegt sie einen Bogen nach oben und holt den nächsten.
    const lift = held ? 0 : 0.5;
    if (held && !this.over) {
      const size = stoneSize(held);
      lay(held.size, heldKey(cairn.slot), cx, cy - size.h, size);
    }
    const y = crow.position.y || cy * SCALE;
    const goal = (cy + lift) * SCALE + 0.2;
    crow.position.set(
      x + cx * SCALE,
      y + (goal - y) * Math.min(1, dt * 12 + (dt === 0 ? 1 : 0)),
      0,
    );
    const flap = Math.sin(now * 17) * 0.55;
    wings[0].rotation.z = flap;
    wings[1].rotation.z = -flap;
    const top = stackTop(cairn.stones);
    const tip = cairn.stones.reduce((a, b) => (b.y + b.h > a.y + a.h ? b : a));
    flag.position.set(x + tip.x * SCALE, top * SCALE, 0);
    flag.rotation.z = -logic.wind * 0.15;
    const figure = this.figures.get(cairn.slot);
    figure?.place(x - 1.25, 1.1, Math.PI * 0.85);
    figure?.show({ stunned: false, moving: false }, dt, this.over);
  }
}

export const steinmaennchen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Steinmaennchen(),
};
