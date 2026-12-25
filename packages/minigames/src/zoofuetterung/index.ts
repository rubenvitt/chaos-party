/**
 * Zoofütterung (MG-160) – Ansicht: von vorn auf fünf Gehege, über jedem Tier sein Wunsch als Bild.
 * Davor schwingt der Affe am Seil. Das Futter in der Hand schwebt groß über der Figur, das nächste
 * klein daneben. Logik in `logic.ts`.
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
  buildCrosshair,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { ZooBot } from './bot.ts';
import { ZOOFUETTERUNG_INFO as INFO } from './info.ts';
import { ZOO_RULES as R, ZooLogic, penX, type ZooEvent } from './logic.ts';

const ZOO = arenaLayout({ form: 'eckig', halfX: 7.2, halfZ: 3.6 });
const FRONT = -2.8;
const BACK = 2.3;
const MONKEY_Y = 4.5;
/** Die Gehege stehen auf einer Terrasse, damit die Futterschilder sie nicht verdecken. */
const TERRACE = 1.5;
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;

/** Banane, Fisch, Möhre, Fleisch. Stehend, etwa 1 m groß. */
const FOOD: readonly (readonly PropPart[])[] = [
  [
    ['ball', [0.34, 0.6, 0.3], '#ffd43b', [0.12, 0.42, 0], LACK],
    ['ball', [0.5, 0.3, 0.28], '#ffd43b', [-0.1, 0.16, 0], { ...LACK, rot: [0, 0, 0.5] }],
    ['ball', [0.3, 0.5, 0.28], '#ffd43b', [-0.02, 0.72, 0], { ...LACK, rot: [0, 0, 0.6] }],
    ['box', [0.12, 0.16, 0.12], '#5c3a1e', [-0.14, 0.94, 0], MATT],
  ],
  [
    ['ball', [0.95, 0.46, 0.3], '#22b8cf', [0.06, 0.4, 0], LACK],
    ['cyl', [0.5, 0.5, 0.14], '#0b7285', [-0.46, 0.4, 0], { ...LACK, detail: 3, rot: [1.57, 0.5] }],
    ['ball', [0.12], '#22222a', [0.34, 0.48, -0.14], LACK],
  ],
  [
    ['cyl', [0.44, 0.06, 0.8], '#ff7a00', [0, 0.38, 0], LACK],
    ['ball', [0.46, 0.36, 0.3], '#37b24d', [0, 0.88, 0], MATT],
  ],
  [
    ['ball', [0.86, 0.6, 0.44], '#c2410c', [0.1, 0.5, 0], LACK],
    ['cyl', [0.16, 0.16, 0.5], '#fff3d6', [-0.42, 0.3, 0], { ...MATT, rot: [0, 0, -0.9] }],
    ['ball', [0.24], '#fff3d6', [-0.6, 0.16, 0], MATT],
  ],
];
/** Körper, Kopf und Schnauze sind bei allen gleich gebaut, das Besondere macht das Tier. */
const beast = (skin: string, snout: string, extra: readonly PropPart[]): readonly PropPart[] => [
  ['ball', [1.4, 1.5, 1.1], skin, [0, 0.8, 0], MATT],
  ['ball', [1.1, 1, 0.95], skin, [0, 1.75, -0.15], MATT],
  ['ball', [0.55, 0.4, 0.4], snout, [0, 1.58, -0.56], MATT],
  ['ball', [0.17], '#22222a', [-0.24, 1.9, -0.6], LACK],
  ['ball', [0.17], '#22222a', [0.24, 1.9, -0.6], LACK],
  ...extra,
];
const BEASTS: readonly (readonly PropPart[])[] = [
  // Pinguin
  beast('#34495e', '#ff9f1a', [['ball', [1, 1.2, 0.5], '#ffffff', [0, 0.75, -0.38], MATT]]),
  // Hase
  beast('#e9d8c4', '#ffffff', [
    ['ball', [0.26, 1, 0.2], '#e9d8c4', [-0.26, 2.5, 0], MATT],
    ['ball', [0.26, 1, 0.2], '#e9d8c4', [0.26, 2.5, 0], MATT],
  ]),
  // Löwe
  beast('#f2b84b', '#fff3d6', [
    ['cyl', [1.75, 1.75, 0.5], '#b5651d', [0, 1.78, 0.18], { ...MATT, detail: 18, rot: [1.57] }],
  ]),
  // Elefant
  beast('#8fa3b5', '#8fa3b5', [
    ['ball', [0.9, 1, 0.2], '#a9bccd', [-0.85, 1.85, 0], MATT],
    ['ball', [0.9, 1, 0.2], '#a9bccd', [0.85, 1.85, 0], MATT],
    ['cyl', [0.24, 0.34, 0.95], '#8fa3b5', [0, 1.1, -0.72], MATT],
  ]),
  // Schwein
  beast('#ffa8c0', '#ff7a9c', [
    ['cyl', [0, 0.34, 0.4], '#ff7a9c', [-0.38, 2.22, -0.1], { ...MATT, rot: [0, 0, 0.4] }],
    ['cyl', [0, 0.34, 0.4], '#ff7a9c', [0.38, 2.22, -0.1], { ...MATT, rot: [0, 0, -0.4] }],
  ]),
];
const FENCE: readonly PropPart[] = [
  ['box', [13.8, TERRACE, 3], '#a8cf6a', [0, -TERRACE / 2, 1.2], MATT],
  ['box', [13.9, 0.16, 0.2], '#8a5a3c', [0, -0.02, -0.26], MATT],
  ['box', [13.6, 0.12, 0.12], '#c98b4f', [0, 0.72, 0], MATT],
  ['box', [13.6, 0.12, 0.12], '#c98b4f', [0, 0.32, 0], MATT],
  ...Array.from({ length: R.pens + 1 }, (_, n): PropPart => {
    return ['box', [0.2, 1, 0.2], '#8a5a3c', [(n - R.pens / 2) * R.penGap, 0.5, 0], MATT];
  }),
];
/** Affe, Ursprung in den Händen am Seil. */
const MONKEY: readonly PropPart[] = [
  ['ball', [0.8, 0.9, 0.66], '#8a5230', [0, -0.95, 0], MATT],
  ['ball', [0.78, 0.7, 0.64], '#8a5230', [0, -0.3, -0.06], MATT],
  ['ball', [0.6, 0.5, 0.3], '#ffd8a8', [0, -0.34, -0.28], MATT],
  ['ball', [0.13], '#22222a', [-0.14, -0.24, -0.44], LACK],
  ['ball', [0.13], '#22222a', [0.14, -0.24, -0.44], LACK],
  ['ball', [0.28, 0.3, 0.12], '#ffd8a8', [-0.44, -0.28, 0], MATT],
  ['ball', [0.28, 0.3, 0.12], '#ffd8a8', [0.44, -0.28, 0], MATT],
  ['cyl', [0.17, 0.17, 0.9], '#8a5230', [-0.26, -0.3, 0.12], { ...MATT, rot: [0, 0, -0.4] }],
  ['cyl', [0.07, 0.07, 5], '#c9a27a', [0, 2.4, 0.1], MATT],
];
const PLATE: readonly PropPart[] = [
  ['cyl', [1.16, 1.16, 0.06], SLOT_COLOR, [-0.2, 0, 0.3], { ...LACK, rot: [1.57], detail: 24 }],
  ['cyl', [1, 1, 0.08], '#fffdf5', [-0.2, 0, 0.27], { ...MATT, rot: [1.57], detail: 24 }],
  ['cyl', [0.66, 0.66, 0.08], '#fffdf5', [0.6, -0.2, 0.27], { ...MATT, rot: [1.57], detail: 20 }],
];

class Zoofuetterung extends KitMinigame<ZooLogic, ZooEvent> {
  private readonly aims = new Map<Slot, TransformNode>();
  private readonly plates = new Map<Slot, TransformNode>();
  private readonly beasts: TransformNode[] = [];
  /** Wann ein Tier zuletzt etwas bekam (Hüpfer) oder ausspuckte (Kopfschütteln). */
  private readonly happyAt = new Map<number, number>();
  private readonly sourAt = new Map<number, number>();
  private monkey: TransformNode | null = null;
  private goods: GoodsPools | null = null;
  private cards: OrderCards | null = null;

  constructor() {
    super(INFO, 'zoo', ZooLogic, ZooBot);
  }

  protected async build(stage: MinigameStage, logic: ZooLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', ZOO, { zoom: 0.74, targetY: 3.1 });
    await buildArena(stage, ZOO, { ort: 'wald', kulisse: true });
    buildProp(stage, 'zaun', FENCE, 0, { y: TERRACE, z: BACK - 1.1, compact: true });
    for (const { index } of logic.pens) {
      const at = { x: penX(index), z: BACK, scale: 0.85, compact: true };
      this.beasts.push(buildProp(stage, 'zootier', BEASTS[index] ?? [], index, at));
    }
    this.monkey = buildProp(stage, 'affe', MONKEY, 0, { y: MONKEY_Y, compact: true });
    this.goods = await GoodsPools.create(stage, 'futter', FOOD, 6);
    const frames = logic.pens.map(() => '#8a5a3c');
    const look = { scale: 0.86, gap: 1.05, most: 1, middle: 0.46 };
    this.cards = await OrderCards.create(stage, { pictures: FOOD, frames, ...look });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const x = logic.keeper(slot)?.x ?? 0;
      this.aims.set(slot, buildCrosshair(stage, player, { size: 0.95 }));
      const plate = buildProp(stage, 'futterschild', PLATE, slot, { x, slotColor, compact: true });
      plate.position.set(x, 2.1, FRONT);
      this.plates.set(slot, plate);
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 0.25 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: ZooLogic): ZooEvent | null {
    if (input.type === 'move') return logic.steer(slot, input.x);
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.toss(slot) : logic.swap(slot);
  }

  protected onEvent(event: ZooEvent, fx: Sdk.MinigameFx, logic: ZooLogic): void {
    const now = logic.clock.time;
    const pen = logic.pens.findIndex(({ index }) => penX(index) === event.x);
    const at = { x: event.x, y: TERRACE + 1.4, z: BACK - 0.8 };
    switch (event.type) {
      case 'throw':
        fx.sound('whoosh', { volume: 0.35 });
        return;
      case 'swap':
        fx.sound('tick', { volume: 0.3 });
        return;
      case 'fed':
        this.happyAt.set(pen, now);
        fx.sound(event.points > R.fed ? 'score' : 'coin');
        fx.burst(event.points > R.fed ? 'stars' : 'sparkle', at);
        return;
      case 'wrong':
        this.sourAt.set(pen, now);
        fx.sound('buzz', { volume: 0.4 });
        fx.burst('smoke', at);
        return;
      case 'miss':
        fx.sound('bump', { volume: 0.25 });
        return;
      case 'steal':
        fx.sound('fall', { volume: 0.5, pitch: 1.5 });
        fx.burst('impact', { ...at, y: MONKEY_Y - 0.6, z: 0 });
        return;
      case 'treat':
        fx.sound('cheer', { volume: 0.5 });
        fx.burst('stars', { ...at, y: MONKEY_Y, z: 0 });
    }
  }

  protected override banner(logic: ZooLogic) {
    return logic.full ? 'Der Affe ist satt!' : undefined;
  }

  protected sync(dt: number, logic: ZooLogic): void {
    const { cards, goods, monkey } = this;
    if (!cards || !goods) return;
    const now = logic.clock.time;
    goods.begin();
    cards.begin();
    for (const { index, since, want } of logic.pens) {
      const x = penX(index);
      const waited = now - since;
      const hungry = waited > R.hungryS;
      const joy = now - (this.happyAt.get(index) ?? -9);
      const sour = now - (this.sourAt.get(index) ?? -9);
      const beast = this.beasts[index];
      beast?.position.set(
        x,
        joy < 0.6 ? TERRACE + Math.sin((joy / 0.6) * Math.PI) * 0.6 : TERRACE,
        BACK,
      );
      if (beast) beast.rotation.y = sour < 0.6 ? Math.sin(sour * 28) * 0.3 : 0;
      if (waited < 0) cards.hide(index);
      else {
        const y = TERRACE + 3.55 + (hungry ? Math.abs(Math.sin(now * 6)) * 0.22 : 0);
        cards.draw(index, { x, y, z: BACK + 0.4 }, [want], [false], hungry ? 1 : 0);
      }
    }
    const x = logic.monkeyX();
    monkey?.position.set(x, MONKEY_Y + Math.abs(x) * 0.07, 0.1);
    if (monkey) monkey.rotation.z = logic.full ? Math.sin(now * 9) * 0.08 : -x * 0.045;
    if (logic.full) goods.put(R.banana, 900, { x: x + 0.45, y: MONKEY_Y - 0.9, z: -0.4 }, 0.7);
    for (const flight of logic.flights.list) {
      const from = { x: flight.fromX, y: 1.6, z: FRONT };
      const to = { x: flight.toX, y: TERRACE + 1, z: BACK - 0.6 };
      const at = throwArc(from, to, flightShare(flight, now), 1.5);
      goods.put(flight.food, 1000 + (flight.id % 500), at, 0.75, now * 8);
    }
    for (const { aim, food, next, readyAt, slot, x: stand } of logic.keepers) {
      this.aims.get(slot)?.position.set(aim.x, TERRACE + 1.15, BACK - 1.3);
      const busy = now < readyAt;
      const pop = busy ? 0.6 : 0.85;
      goods.put(food, 2000 + slot * 10, { x: stand - 0.2, y: 1.73, z: FRONT - 0.1 }, pop);
      goods.put(next, 2001 + slot * 10, { x: stand + 0.6, y: 1.67, z: FRONT - 0.1 }, 0.5);
      const figure = this.figures.get(slot);
      figure?.place(stand, FRONT + 0.5, 0);
      figure?.badge.position.set(stand + 0.75, 0.6, FRONT);
      figure?.show({ stunned: false, moving: false, dashing: busy }, dt, this.over);
    }
    goods.end();
    cards.end();
  }
}

export const zoofuetterung: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Zoofuetterung(),
};
