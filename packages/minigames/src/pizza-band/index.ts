/**
 * Pizza-Band (MG-155) – Ansicht: Rundband um den Steinofen, schräg von vorn. Über jeder Pizza steht
 * auf einer Karte, was ihr noch fehlt; der Belag für A und B schwebt links und rechts über der
 * eigenen Figur. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, flightShare, throwArc } from '@chaos-party/minigame-kit';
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
import { PizzaBot } from './bot.ts';
import { PIZZA_BAND_INFO as INFO } from './info.ts';
import { PIZZA_RULES as R, PizzaLogic, type PizzaEvent } from './logic.ts';

const SEAT = 5.75;
const HALL = arenaLayout({ form: 'rund', radius: 6.4 });
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;
const BELT_Y = 0.62;

const BELT: readonly PropPart[] = [
  ['ring', [R.radius * 2, 1.9], '#3b3b44', [0, 0, 0], { ...MATT, detail: 48, scale: [1, 0.3, 1] }],
];
/** Querstreifen, die mitlaufen: So sieht man das Tempo. */
const SLATS: readonly PropPart[] = Array.from({ length: 21 }, (_, n): PropPart => {
  const a = (n / 21) * Math.PI * 2;
  const at = [Math.cos(a) * R.radius, 0, Math.sin(a) * R.radius];
  return ['box', [1.5, 0.06, 0.1], '#6b7280', at, { ...MATT, rot: [0, -a] }];
});
const OVEN: readonly PropPart[] = [
  ['cyl', [3.2, 3.5, 0.9], '#b5533c', [0, 0.45, 0], { ...MATT, detail: 24 }],
  ['ball', [3.1, 2.6, 3.1], '#d9694c', [0, 0.9, 0], { ...MATT, detail: 18 }],
  ['cyl', [0.6, 0.7, 1.2], '#8a3b2a', [0.5, 2.4, 0.5], MATT],
  ['cyl', [1.5, 1.5, 0.3], '#2b1a14', [0, 1, -1.42], { ...MATT, rot: [Math.PI / 2] }],
  ['ball', [0.9, 0.5, 0.2], '#ff9f1a', [0, 0.85, -1.56], { ...LACK, emissive: 0.9 }],
];
const PIZZA: readonly PropPart[] = [
  ['cyl', [1.62, 1.5, 0.16], '#d99a4e', [0, 0.08, 0], { ...MATT, detail: 24 }],
  ['cyl', [1.36, 1.36, 0.18], '#ffd977', [0, 0.1, 0], { ...MATT, detail: 24 }],
];
/** Belag: Pilz, Salami, Paprika, Oliven, Ananas. Steht aufrecht, Blick nach vorn. */
const TOPPINGS: readonly (readonly PropPart[])[] = [
  [
    ['ball', [0.9, 0.56, 0.5], '#b98a63', [0, 0.52, 0], MATT],
    ['box', [0.26, 0.44, 0.3], '#fff3d6', [0, 0.2, 0], MATT],
  ],
  [
    ['cyl', [0.86, 0.86, 0.2], '#c92a2a', [0, 0.43, 0], { ...LACK, rot: [Math.PI / 2] }],
    ['ball', [0.16, 0.16, 0.1], '#ffc9c9', [-0.18, 0.55, -0.1], MATT],
    ['ball', [0.16, 0.16, 0.1], '#ffc9c9', [0.18, 0.3, -0.1], MATT],
  ],
  [
    ['ball', [0.44, 0.76, 0.4], '#40c057', [-0.2, 0.4, 0], LACK],
    ['ball', [0.44, 0.76, 0.4], '#40c057', [0.2, 0.4, 0], LACK],
    ['box', [0.12, 0.28, 0.12], '#2b6b2f', [0, 0.86, 0], MATT],
  ],
  [
    ['ring', [0.4, 0.2], '#3b2f63', [-0.24, 0.28, 0], { ...LACK, rot: [Math.PI / 2] }],
    ['ring', [0.4, 0.2], '#3b2f63', [0.24, 0.28, 0], { ...LACK, rot: [Math.PI / 2] }],
    ['ring', [0.4, 0.2], '#3b2f63', [0, 0.68, 0], { ...LACK, rot: [Math.PI / 2] }],
  ],
  [
    [
      'cyl',
      [0.95, 0.95, 0.24],
      '#ffd43b',
      [0, 0.36, 0],
      { ...LACK, detail: 3, rot: [-1.57, 0.52] },
    ],
    ['box', [0.5, 0.12, 0.28], '#e67700', [0, 0.18, 0], MATT],
  ],
];
const HANDS: readonly PropPart[] = [
  ['box', [2.05, 0.92, 0.05], SLOT_COLOR, [0, 0, 0.12], LACK],
  ['box', [0.92, 0.78, 0.05], '#fffdf5', [-0.49, 0, 0.08], { ...MATT, emissive: 0.3 }],
  ['box', [0.92, 0.78, 0.05], '#fffdf5', [0.49, 0, 0.08], { ...MATT, emissive: 0.3 }],
];

interface Seat {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly hands: TransformNode;
}

class PizzaBand extends KitMinigame<PizzaLogic, PizzaEvent> {
  private readonly seats = new Map<Slot, Seat>();
  private readonly plates: TransformNode[] = [];
  private slats: TransformNode | null = null;
  private goods: GoodsPools | null = null;
  private cards: OrderCards | null = null;

  constructor() {
    super(INFO, 'pizza', PizzaLogic, PizzaBot);
  }

  protected async build(stage: MinigameStage, logic: PizzaLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', HALL, { zoom: 0.88, targetY: 0.7 });
    await buildArena(stage, HALL, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'band', BELT, 0, { y: BELT_Y - 0.28, compact: true });
    this.slats = buildProp(stage, 'bandstreifen', SLATS, 0, { y: BELT_Y - 0.02, compact: true });
    buildProp(stage, 'steinofen', OVEN, 0, { compact: true });
    for (const { index } of logic.pizzas) {
      this.plates.push(buildProp(stage, 'pizza', PIZZA, index, { compact: true }));
    }
    this.goods = await GoodsPools.create(stage, 'belag', TOPPINGS, 8);
    const frames = logic.pizzas.map(() => '#c98b4f');
    const look = { scale: 0.56, gap: 0.6, most: 3 };
    this.cards = await OrderCards.create(stage, { pictures: TOPPINGS, frames, ...look });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const angle = logic.baker(slot)?.angle ?? 0;
      const [x, z] = [Math.cos(angle) * SEAT, Math.sin(angle) * SEAT];
      const hands = buildProp(stage, 'belaghaende', HANDS, slot, {
        ...{ x, y: 2.35, z, slotColor, compact: true },
      });
      this.seats.set(slot, { x, z, turn: Math.atan2(-x, -z), hands });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 3.2 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PizzaLogic): PizzaEvent | null {
    return input.type === 'press' ? logic.toss(slot, input.button === 'a' ? 0 : 1) : null;
  }

  protected onEvent(event: PizzaEvent, fx: Sdk.MinigameFx): void {
    const { angle, slot, type } = event;
    const at = { x: Math.cos(angle) * R.radius, y: 1, z: Math.sin(angle) * R.radius };
    switch (type) {
      case 'throw':
        fx.sound('whoosh', { volume: 0.3, pitch: 1.3 });
        return;
      case 'top':
        fx.sound('coin', { volume: 0.5 });
        fx.burst('sparkle', at);
        return;
      case 'finish':
        fx.sound('score');
        fx.burst('confetti', { ...at, y: 1.6 }, this.figures.get(slot)?.player.color);
        return;
      case 'wrong':
        fx.sound('buzz', { volume: 0.5 });
        fx.burst('smoke', at);
        return;
      case 'miss':
        fx.sound('tick', { volume: 0.25 });
    }
  }

  protected sync(dt: number, logic: PizzaLogic): void {
    const { cards, goods } = this;
    if (!cards || !goods) return;
    const now = logic.clock.time;
    if (this.slats) this.slats.rotation.y = -logic.angle;
    goods.begin();
    cards.begin();
    for (const { desk, freshAt, index } of logic.pizzas) {
      const angle = logic.place(index);
      const [x, z] = [Math.cos(angle) * R.radius, Math.sin(angle) * R.radius];
      const plate = this.plates[index];
      plate?.setEnabled(now >= freshAt);
      plate?.position.set(x, BELT_Y, z);
      if (now < freshAt) {
        cards.hide(index);
        continue;
      }
      cards.draw(index, { x, y: BELT_Y + 1.12, z: z + 0.45 }, desk.wants, desk.done);
      for (const [n, kind] of desk.wants.entries()) {
        if (!desk.done[n]) continue;
        const a = angle + (n / 3) * Math.PI * 2;
        const at = { x: x + Math.cos(a) * 0.36, y: BELT_Y + 0.16, z: z + Math.sin(a) * 0.36 - 0.1 };
        goods.put(kind, index * 10 + n, at, 0.45);
      }
    }
    for (const flight of logic.flights.list) {
      const seat = this.seats.get(flight.slot);
      const angle = logic.baker(flight.slot)?.angle ?? 0;
      if (!seat) continue;
      const from = { x: seat.x + (flight.hand - 0.5) * 1.2, y: 1.9, z: seat.z };
      const to = { x: Math.cos(angle) * R.radius, y: BELT_Y, z: Math.sin(angle) * R.radius };
      const at = throwArc(from, to, flightShare(flight, now), 0.8);
      goods.put(flight.kind, 1000 + (flight.id % 500), at, 0.6);
    }
    for (const { hands, readyAt, slot } of logic.bakers) {
      const seat = this.seats.get(slot);
      if (!seat) continue;
      for (const hand of [0, 1] as const) {
        if (now < readyAt[hand]) continue;
        const at = { x: seat.x + (hand - 0.5) * 0.98, y: 2.35 - 0.24, z: seat.z - 0.05 };
        goods.put(hands[hand], 2000 + slot * 10 + hand, at, 0.74);
      }
      const threw = readyAt.some((at) => now < at && now > at - R.refillS + 0.02);
      const figure = this.figures.get(slot);
      figure?.place(seat.x, seat.z, seat.turn);
      figure?.show({ stunned: false, moving: false, dashing: threw }, dt, this.over);
    }
    goods.end();
    cards.end();
  }
}

export const pizzaBand: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PizzaBand(),
};
