/**
 * Pausenbrot-Fabrik (MG-151) – Ansicht: runde Küche von oben. In der Mitte sechs Kisten, am Rand
 * die Tresen in Slot-Farbe, daneben liegt die Bestellkarte: von links nach rechts belegen. Das
 * nächste Bild pulsiert. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  GoodsPools,
  KitMinigame,
  OrderCards,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BrotBot } from './bot.ts';
import { PAUSENBROT_FABRIK_INFO as INFO } from './info.ts';
import { BROT_RULES as R, BrotLogic, CRATES, type BrotEvent } from './logic.ts';

const FLOOR = arenaLayout({ form: 'rund', radius: R.radius + 0.4 });
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;
const GOLD = '#ffd43b';

const CRATE: readonly PropPart[] = [
  ['cyl', [1.75, 1.6, 0.5], '#a8703c', [0, 0.25, 0], { ...MATT, detail: 20 }],
  ['cyl', [1.5, 1.5, 0.04], '#5c3a1e', [0, 0.5, 0], { ...MATT, detail: 20 }],
];
const COUNTER: readonly PropPart[] = [
  ['cyl', [2.1, 1.9, 0.6], SLOT_COLOR, [0, 0.3, 0], { ...LACK, detail: 24 }],
  ['cyl', [1.85, 1.85, 0.05], '#fffdf5', [0, 0.62, 0], { ...MATT, detail: 24 }],
];
const BREAD: readonly PropPart[] = [
  ['box', [1.05, 0.14, 0.9], '#c98b4f', [0, 0.07, 0], MATT],
  ['box', [0.92, 0.16, 0.77], '#f6dba6', [0, 0.08, 0], MATT],
];
const SHINE: readonly PropPart[] = [
  ['ring', [2.35, 0.14], GOLD, [0, 0.62, 0], { ...LACK, detail: 28, emissive: 0.7 }],
];
/** Sechs Zutaten, jede mit eigener Farbe und eigenem Umriss von oben. */
const FOOD: readonly (readonly PropPart[])[] = [
  // Käse: Dreieck mit Löchern
  [
    ['cyl', [1.05, 1.05, 0.2], '#ffc933', [0, 0.1, 0], { ...MATT, detail: 3 }],
    ['cyl', [0.2, 0.2, 0.22], '#d99a12', [0.08, 0.1, 0], MATT],
  ],
  // Tomate: Scheibe mit hellen Kammern
  [
    ['cyl', [0.84, 0.84, 0.2], '#e0233d', [0, 0.1, 0], LACK],
    ['box', [0.6, 0.22, 0.12], '#ffb3a7', [0, 0.1, 0], LACK],
    ['box', [0.12, 0.22, 0.6], '#ffb3a7', [0, 0.1, 0], LACK],
  ],
  // Salat: krauses Blatt
  [
    ['ball', [0.62, 0.2, 0.9], '#37b24d', [-0.2, 0.1, 0], MATT],
    ['ball', [0.62, 0.2, 0.9], '#37b24d', [0.2, 0.1, 0], MATT],
    ['box', [0.08, 0.22, 0.8], '#b2f2bb', [0, 0.1, 0], MATT],
  ],
  // Spiegelei
  [
    ['ball', [0.95, 0.16, 0.8], '#ffffff', [0, 0.08, 0], LACK],
    ['ball', [0.4, 0.3, 0.4], '#ff9f1a', [0.08, 0.14, 0], LACK],
  ],
  // Schinken: rosa Rechteck mit Fettrand
  [
    ['box', [0.95, 0.14, 0.62], '#ffffff', [0, 0.07, 0], MATT],
    ['box', [0.85, 0.18, 0.46], '#ff8fab', [0, 0.09, 0], MATT],
  ],
  // Gurke: drei kleine Scheiben
  [
    ['cyl', [0.46, 0.46, 0.18], '#0b7a5e', [-0.26, 0.09, -0.15], LACK],
    ['cyl', [0.46, 0.46, 0.18], '#0b7a5e', [0.26, 0.09, -0.15], LACK],
    ['cyl', [0.46, 0.46, 0.18], '#0b7a5e', [0, 0.09, 0.3], LACK],
  ],
];

class PausenbrotFabrik extends KitMinigame<BrotLogic, BrotEvent> {
  private goods: GoodsPools | null = null;
  private cards: OrderCards | null = null;
  private readonly shine = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'brot', BrotLogic, BrotBot);
  }

  protected async build(stage: MinigameStage, logic: BrotLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', FLOOR, { zoom: 0.82 });
    await buildArena(stage, FLOOR, { ort: 'kueche', kulisse: true });
    for (const { kind, x, z } of CRATES) buildProp(stage, 'zutatenkiste', CRATE, kind, { x, z });
    this.goods = await GoodsPools.create(stage, 'zutat', FOOD, 5);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const { x = 0, z = 0 } = logic.counter(slot) ?? {};
      await stage.pace();
      buildProp(stage, 'tresen', COUNTER, slot, { x, z, slotColor });
      buildProp(stage, 'brotscheibe', BREAD, slot, { x, y: 0.64, z });
      this.shine.set(slot, buildProp(stage, 'goldrand', SHINE, slot, { x, z, hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
    const frames = ctx.players.map(({ color }) => color);
    const look = { scale: 0.78, gap: 0.88, lying: true, most: 4 };
    this.cards = await OrderCards.create(stage, { pictures: FOOD, frames, ...look });
  }

  protected input(slot: Slot, input: MinigameInput, logic: BrotLogic): BrotEvent | null {
    if (input.type === 'move') return logic.steer(slot, input.x, input.y);
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.take(slot) : logic.toss(slot);
  }

  protected override status(slot: Slot, logic: BrotLogic) {
    return logic.counter(slot)?.gold ? 'Goldbrot!' : undefined;
  }

  protected onEvent(event: BrotEvent, fx: Sdk.MinigameFx, logic: BrotLogic): void {
    const at = { x: event.x, y: 1, z: event.z };
    const color = this.figures.get(event.slot)?.player.color;
    switch (event.type) {
      case 'take':
        fx.sound('pop', { volume: 0.4 });
        return;
      case 'throw':
        fx.sound('whoosh', { volume: 0.4, pitch: 1.2 });
        return;
      case 'splat':
        fx.sound('splash', { volume: 0.4 });
        fx.burst('splash', { ...at, y: 0.2 }, '#ff8fab');
        return;
      case 'layer':
        fx.sound('tick', { pitch: 0.9 + (logic.counter(event.slot)?.desk.count ?? 0) * 0.12 });
        return;
      case 'finish':
      case 'gold':
        fx.sound(event.type === 'gold' ? 'score' : 'coin');
        fx.burst(event.type === 'gold' ? 'stars' : 'sparkle', at, color);
        return;
      case 'slip':
        fx.sound('buzz', { volume: 0.5 });
        fx.burst('smoke', at);
        return;
      case 'refuse':
        fx.sound('bump', { volume: 0.3 });
        return;
      case 'won':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: BrotLogic): void {
    const { cards, goods } = this;
    const now = logic.clock.time;
    if (!cards || !goods) return;
    goods.begin();
    cards.begin();
    for (const { kind, x, z } of CRATES) {
      for (let n = 0; n < (logic.stock[kind] ?? 0); n++) {
        const side = n === 0 ? -0.34 : 0.34;
        goods.put(kind, n, { x: x + side, y: 0.5 + n * 0.12, z: z + side * 0.3 }, 0.95, n * 0.7);
      }
    }
    for (const [index, counter] of logic.counters.entries()) {
      const { desk, gold, slot, x, z } = counter;
      const layers = desk.wants.filter((_, n) => desk.done[n]);
      for (const [n, kind] of layers.entries()) {
        goods.put(kind, slot * 10 + n, { x, y: 0.8 + n * 0.13, z }, 0.92, n * 0.5);
      }
      const below = z < -0.5 ? -1 : 1;
      const card = { x, y: 0.25, z: z + below * 1.75 };
      cards.draw(index, card, desk.wants, desk.done, 0.5 + 0.5 * Math.sin(now * 7));
      const rim = this.shine.get(slot);
      rim?.setEnabled(gold);
      rim?.scaling.setAll(1 + Math.sin(now * 6) * 0.05);
    }
    for (const { fromX, fromZ, id, kind, x, z } of logic.air) {
      const far = Math.hypot(x - fromX, z - fromZ);
      const y = 0.9 + Math.sin(Math.min(1, far / 4.5) * Math.PI) * 0.9;
      goods.put(kind, 100 + (id % 90), { x, y, z }, 1, now * 9);
    }
    for (const cook of logic.cooks) {
      const { heading, held, slot, x, z } = cook;
      if (held !== null) {
        const at = { x: x + Math.sin(heading) * 0.6, y: 1.1, z: z + Math.cos(heading) * 0.6 };
        goods.put(held, slot * 10 + 9, at, 0.95, heading);
      }
      const figure = this.figures.get(slot);
      figure?.place(x, z, heading);
      figure?.show({ stunned: false, moving: isMoving(cook) }, dt, this.over);
    }
    goods.end();
    cards.end();
  }
}

export const pausenbrotFabrik: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PausenbrotFabrik(),
};
