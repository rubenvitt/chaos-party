/**
 * Eiswagen (MG-153) – Ansicht: vier Eiswagen nebeneinander, von vorn. Oben hängt die Bestellung als
 * Bild (von links nach rechts stapeln), auf der Theke stehen drei Kübel. Kommt die Sonne hervor,
 * wird sie groß und gelb, und die Kugeln werden sichtbar kleiner. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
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
import { EisBot } from './bot.ts';
import { EISWAGEN_INFO as INFO } from './info.ts';
import { EIS_RULES as R, EisLogic, type EisEvent, type Wagon } from './logic.ts';

const LANE = 3.5;
const BEACH = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: LANE, length: 5 });
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;
const SOFT = { finish: 'matt', detail: 10, emissive: 0.12 } as const;
const COUNTER_Y = 1.1;
const FRONT = -0.7;
const TUB = 0.98;

const WAGON: readonly PropPart[] = [
  ['box', [3.1, 0.95, 1.1], SLOT_COLOR, [0, 0.52, 0], LACK],
  ['box', [3.2, 0.12, 1.25], '#fffdf5', [0, 1.05, 0], LACK],
  ['cyl', [0.7, 0.7, 0.14], '#3b3b44', [-1, 0.35, -0.6], { ...MATT, rot: [Math.PI / 2] }],
  ['cyl', [0.7, 0.7, 0.14], '#3b3b44', [1, 0.35, -0.6], { ...MATT, rot: [Math.PI / 2] }],
];
/** Drei Sorten, jede mit eigener Farbe **und** eigenem Belag: Streusel, Kirsche, Waffelröllchen. */
const FLAVORS = ['#ff8fc7', '#fff0a8', '#8a5230'] as const;
const topping = (kind: number): readonly PropPart[] => {
  if (kind === 0) {
    return [-0.22, 0, 0.22].map((x, n): PropPart => {
      const at = [x, 0.72 + (n === 1 ? 0.06 : 0), -0.16];
      return ['box', [0.08, 0.08, 0.24], '#ffffff', at, { ...LACK, rot: [0, n - 1, 0.5] }];
    });
  }
  if (kind === 1) return [['ball', [0.3], '#e0233d', [0, 0.86, -0.05], LACK]];
  return [['cyl', [0.14, 0.14, 0.6], '#ffd8a8', [0.16, 0.9, 0], { ...MATT, rot: [0, 0, -0.5] }]];
};
const SCOOPS = FLAVORS.map((color, kind): readonly PropPart[] => [
  ['ball', [0.86, 0.8, 0.86], color, [0, 0.4, 0], SOFT],
  ...topping(kind),
]);
const TUBS = FLAVORS.map((color, kind): readonly PropPart[] => [
  ['cyl', [0.88, 0.76, 0.34], '#c9ced6', [0, 0.17, 0], { finish: 'metall', detail: 18 }],
  ['ball', [0.8, 0.5, 0.8], color, [0, 0.34, 0], SOFT],
  ...topping(kind).map(([shape, size, hex, at = [], options]): PropPart => [
    shape,
    size,
    hex,
    [at[0] ?? 0, (at[1] ?? 0) - 0.12, (at[2] ?? 0) - 0.1],
    options ?? {},
  ]),
]);
const CONE: readonly PropPart[] = [
  ['cyl', [0.62, 0.08, 0.95], '#e8a95b', [0, 0, 0], MATT],
  ['ring', [0.6, 0.1], '#c97b16', [0, 0.46, 0], MATT],
];
/** Rahmen um den gewählten Kübel. */
const PICK: readonly PropPart[] = [
  ['ring', [1.02, 0.14], SLOT_COLOR, [0, 0.1, 0], { ...LACK, detail: 24, emissive: 0.5 }],
  ['cyl', [0.4, 0, 0.36], SLOT_COLOR, [0, 1.12, -0.1], { ...LACK, detail: 4, emissive: 0.5 }],
];
const SUN: readonly PropPart[] = [
  ['ball', [2.2], '#ffd43b', [0, 0, 0], { ...MATT, detail: 18, emissive: 0.9 }],
  ...Array.from({ length: 10 }, (_, n): PropPart => {
    const a = (n / 10) * Math.PI * 2;
    const at = [Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0];
    return ['box', [0.7, 0.2, 0.1], '#ffb400', at, { ...MATT, rot: [0, 0, a], emissive: 0.8 }];
  }),
];
const CLOUD: readonly PropPart[] = [
  ['ball', [2.4, 1.5, 1], '#ffffff', [0, 0, 0], { ...MATT, emissive: 0.4 }],
  ['ball', [1.8, 1.2, 1], '#ffffff', [-1.2, -0.2, 0], { ...MATT, emissive: 0.4 }],
  ['ball', [1.9, 1.3, 1], '#ffffff', [1.2, -0.15, 0], { ...MATT, emissive: 0.4 }],
];
const PARTY: readonly PropPart[] = [
  ['cyl', [0, 0.7, 1], '#ff6b6b', [0, 0.5, 0], LACK],
  ['ball', [0.3], '#ffd43b', [0, 1.05, 0], { ...LACK, emissive: 0.5 }],
  ['ring', [0.62, 0.1], '#4dabf7', [0, 0.12, 0], LACK],
];

interface Kit {
  readonly x: number;
  readonly cone: TransformNode;
  readonly pick: TransformNode;
  readonly hat: TransformNode;
}

class Eiswagen extends KitMinigame<EisLogic, EisEvent> {
  private readonly kits = new Map<Slot, Kit>();
  private scoops: GoodsPools | null = null;
  private cards: OrderCards | null = null;
  private sun: TransformNode | null = null;
  private cloud: TransformNode | null = null;
  private light = 0;

  constructor() {
    super(INFO, 'eis', EisLogic, EisBot);
  }

  protected async build(stage: MinigameStage, _logic: EisLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', BEACH, {
      position: { x: 0, y: 7, z: -15.5 },
      target: { x: 0, y: 2.55, z: 0 },
    });
    await buildArena(stage, BEACH, { ort: 'teich', kulisse: true });
    this.sun = buildProp(stage, 'sonne', SUN, 0, { y: 6.6, z: 3.5, compact: true });
    this.cloud = buildProp(stage, 'wolke', CLOUD, 0, { y: 6.4, z: 2.4, compact: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'eiswagen', WAGON, slot, { x, z: FRONT, slotColor, compact: true });
      for (const [kind, parts] of TUBS.entries()) {
        const at = { x: x + (kind - 1) * TUB, y: COUNTER_Y, z: FRONT - 0.1, compact: true };
        buildProp(stage, 'eiskuebel', parts, `${slot}-${kind}`, at);
      }
      this.kits.set(slot, {
        x,
        cone: buildProp(stage, 'eiswaffel', CONE, slot),
        pick: buildProp(stage, 'sortenring', PICK, slot, { slotColor, compact: true }),
        hat: buildProp(stage, 'partyhut', PARTY, slot, { hidden: true, scale: 0.8 }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 0.35 }));
    }
    this.scoops = await GoodsPools.create(stage, 'eiskugel', SCOOPS, count * 3);
    const frames = ctx.players.map(({ color }) => color);
    const look = { scale: 0.62, gap: 0.68, most: 4, middle: 0.5 };
    this.cards = await OrderCards.create(stage, { pictures: SCOOPS, frames, ...look });
  }

  protected input(slot: Slot, input: MinigameInput, logic: EisLogic): EisEvent | null {
    if (input.type === 'move') return logic.point(slot, input.x);
    return input.type === 'press' ? logic.press(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: EisLogic) {
    return logic.wagon(slot)?.party ? 'Geburtstag!' : undefined;
  }

  protected override banner(logic: EisLogic) {
    if (logic.sunny) return 'Sonne! Das Eis schmilzt!';
    return logic.brightening ? 'Gleich kommt die Sonne' : undefined;
  }

  protected onEvent(event: EisEvent, fx: Sdk.MinigameFx): void {
    if (!('slot' in event)) {
      fx.sound(event.type === 'sun' ? 'go' : 'whoosh', { volume: 0.5 });
      return;
    }
    const x = this.kits.get(event.slot)?.x ?? 0;
    const at = { x: x + 1.1, y: 2.4, z: FRONT - 0.5 };
    switch (event.type) {
      case 'scoop':
        fx.sound('pop', { pitch: 0.9 + event.kind * 0.12 });
        return;
      case 'wrong':
        fx.sound('buzz', { volume: 0.4 });
        fx.burst('smoke', at);
        return;
      case 'drip':
        fx.sound('splash', { volume: 0.35, pitch: 1.4 });
        fx.burst('splash', { ...at, y: 1.4 }, FLAVORS[event.kind]);
        return;
      case 'serve':
        fx.sound(event.whole ? 'coin' : 'tick');
        if (event.points > R.partyExtra) fx.burst('confetti', at);
        else if (event.whole) fx.burst('sparkle', at);
    }
  }

  protected sync(dt: number, logic: EisLogic): void {
    const now = logic.clock.time;
    const goal = logic.sunny ? 1 : logic.brightening ? 0.35 : 0;
    this.light += (goal - this.light) * Math.min(1, dt * 5 || 1);
    this.sun?.scaling.setAll(0.55 + this.light * 0.55);
    if (this.sun) this.sun.rotation.z = now * 0.3;
    this.cloud?.position.set(-this.light * 5.2, 6.4 - this.light * 0.3, 2.4);
    this.scoops?.begin();
    this.cards?.begin();
    for (const [index, wagon] of logic.wagons.entries()) this.syncWagon(index, wagon, now, dt);
    this.scoops?.end();
    this.cards?.end();
  }

  private syncWagon(index: number, wagon: Wagon, now: number, dt: number): void {
    const { cone, desk, party, pick, scoopedAt, slot } = wagon;
    const kit = this.kits.get(slot);
    if (!kit) return;
    const { x } = kit;
    kit.pick.position.set(x + (pick - 1) * TUB, COUNTER_Y, FRONT - 0.1);
    // Die neue Kundin ist erst mit ihrer Karte da.
    const here = now >= wagon.arrivedAt;
    const hand = { x: x + 1.18, y: 1.75, z: FRONT - 0.75 };
    kit.cone.position.set(hand.x, hand.y, hand.z);
    kit.hat.setEnabled(party && here);
    kit.hat.position.set(x - 1.45, 4.9 + Math.abs(Math.sin(now * 4)) * 0.12, FRONT + 0.4);
    let y = hand.y + 0.36;
    for (const [n, { ice, kind }] of cone.entries()) {
      if (ice <= 0) continue;
      const node = this.scoops?.put(kind, slot * 10 + n, { ...hand, y }, 0.72);
      // Schmelzen: flacher und breiter, dann weg.
      node?.scaling.set(0.72 * (0.6 + ice * 0.4), 0.72 * (0.3 + ice * 0.7), 0.72);
      y += 0.44 * (0.3 + ice * 0.7);
    }
    if (here) {
      const at = { x, y: 4.45, z: FRONT + 0.5 };
      this.cards?.draw(index, at, desk.wants, desk.done, 0.5 + 0.5 * Math.sin(now * 7));
    } else this.cards?.hide(index);
    const dip = now - scoopedAt < 0.25;
    const figure = this.figures.get(slot);
    figure?.place(x + (pick - 1) * 0.35, 0.65, Math.PI, 0.75 - (dip ? 0.12 : 0));
    figure?.badge.position.set(x, 0.55, FRONT - 0.72);
    figure?.show({ stunned: false, moving: dip }, dt, this.over);
  }
}

export const eiswagen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Eiswagen(),
};
