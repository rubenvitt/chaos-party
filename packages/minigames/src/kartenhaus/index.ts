/**
 * Kartenhaus (MG-074) – Ansicht: ein runder Tisch auf dem Dachboden, davor vier Häuser aus Karten.
 * Über jedem schwebt die eigene Hand mit der nächsten Karte und zittert so stark wie in der Logik.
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
import { KartenBot } from './bot.ts';
import { KARTENHAUS_INFO as INFO } from './info.ts';
import { KARTEN_RULES as R, KartenLogic, type CardHouse, type KartenEvent } from './logic.ts';

const ATTIC = arenaLayout({ form: 'rund', radius: 6.8 });
const LANE = 3.25;
/** Tischhöhe, Stockwerk und Zeltbreite. */
const TOP = 1.1;
const FLOOR = 0.82;
const TENT = 0.66;
/** Darüber heißt die Hand zittrig. */
const CALM = 0.35;
const MATT = { finish: 'matt', detail: 40 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const TABLE: readonly PropPart[] = [
  ['cyl', [13.4, 13.4, 0.24], '#8a5a3c', [0, TOP - 0.13, 1.2], MATT],
  ['cyl', [12.6, 12.6, 0.05], '#2f7d5b', [0, TOP - 0.01, 1.2], MATT],
  ['cyl', [1.6, 2.6, TOP], '#6b4428', [0, TOP / 2 - 0.1, 1.2], MATT],
];
const card = (side: 1 | -1): PropPart => [
  'box',
  [0.05, FLOOR * 1.02, 0.72],
  side > 0 ? '#ffffff' : SLOT_COLOR,
  [side * 0.16, FLOOR / 2 - 0.02, 0],
  { ...LACK, rot: [0, 0, side * 0.4] },
];
const TENT_PARTS: readonly PropPart[] = [
  card(-1),
  card(1),
  ['box', [TENT, 0.05, 0.74], '#fff6ea', [0, FLOOR - 0.03, 0], LACK],
];
const HAND: readonly PropPart[] = [
  ['ball', [0.5, 0.34, 0.5], '#f2c199', [0, 0.42, 0], LACK],
  ['ball', [0.2, 0.36, 0.2], '#f2c199', [-0.16, 0.2, -0.06], LACK],
  ['ball', [0.2, 0.36, 0.2], '#f2c199', [0.16, 0.2, -0.06], LACK],
  ['cyl', [0.36, 0.42, 0.26], SLOT_COLOR, [0, 0.66, 0], LACK],
  ['box', [0.5, 0.7, 0.05], '#fff6ea', [0, -0.16, 0], { ...LACK, rot: [0, 0.3, 0] }],
];
const ringOf = (color: string): readonly PropPart[] => [
  ['ring', [1, 0.16], color, [0, 0, 0], { emissive: 0.7, detail: 26 }],
];
/** Niesanlauf vor der Nase. */
const SNEEZE: readonly PropPart[] = [
  ['ball', [0.8], '#d9f2ff', [0, 0, 0], { emissive: 0.4, alpha: 0.75, detail: 14 }],
  ['ball', [0.5], '#ffffff', [0.4, 0.2, 0], { emissive: 0.4, alpha: 0.8, detail: 12 }],
  ['ball', [0.45], '#ffffff', [-0.38, 0.16, 0], { emissive: 0.4, alpha: 0.8, detail: 12 }],
];

interface Site extends Record<'house' | 'hand' | 'calm' | 'shaky' | 'nose', TransformNode> {
  readonly x: number;
  readonly tents: readonly (readonly TransformNode[])[];
}

class Kartenhaus extends KitMinigame<KartenLogic, KartenEvent> {
  private readonly sites = new Map<Slot, Site>();

  constructor() {
    super(INFO, 'karten', KartenLogic, KartenBot);
  }

  protected async build(stage: MinigameStage, _logic: KartenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ATTIC, {
      position: { x: 0, y: 5, z: -11.2 },
      target: { x: 0, y: 2.7, z: 0 },
    });
    await buildArena(stage, ATTIC, { ort: 'dachboden', kulisse: true });
    buildProp(stage, 'kartentisch', TABLE, 0);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      const house = buildProp(stage, 'kartenhaus', [], slot, { x, y: TOP, z: -1.2 });
      const tents = R.floors.map((wide, floor) =>
        Array.from({ length: wide }, (_, n) =>
          buildProp(
            stage,
            'kartenzelt',
            TENT_PARTS,
            `${String(slot)}-${String(floor)}${String(n)}`,
            {
              parent: house,
              x: (n - (wide - 1) / 2) * TENT,
              y: floor * FLOOR,
              slotColor,
              hidden: true,
            },
          ),
        ),
      );
      this.sites.set(slot, {
        x,
        house,
        tents,
        hand: buildProp(stage, 'kartenhand', HAND, slot, { x, slotColor }),
        calm: buildProp(stage, 'ruhering', ringOf('#4fd66a'), slot, { x, hidden: true }),
        shaky: buildProp(stage, 'zitterring', ringOf('#ff5a3c'), slot, { x, hidden: true }),
        nose: buildProp(stage, 'nieswolke', SNEEZE, slot, { x, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KartenLogic): KartenEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.place(slot) : logic.sneeze(slot);
  }

  protected override status(slot: Slot, logic: KartenLogic) {
    const me = logic.table(slot);
    if (!me) return undefined;
    if (me.sneezeAt !== null) return 'Haaa…';
    if (me.wobble > 0.65) return 'wackelt!';
    return logic.canSneeze(me) ? 'B: niesen' : undefined;
  }

  protected override banner(logic: KartenLogic) {
    return logic.tables.some(({ sneezeAt }) => sneezeAt !== null) ? 'Haaa… haaa…' : undefined;
  }

  protected onEvent(event: KartenEvent, fx: Sdk.MinigameFx, logic: KartenLogic): void {
    const { slot, type } = event;
    const floor = logic.table(slot)?.floor ?? 0;
    const at = { x: this.sites.get(slot)?.x ?? 0, y: TOP + (floor + 0.6) * FLOOR, z: -1.6 };
    switch (type) {
      case 'place': {
        fx.sound('tick', { pitch: 0.9 + floor * 0.15 });
        return;
      }
      case 'shaky': {
        fx.sound('bump', { volume: 0.4, pitch: 1.4 });
        return;
      }
      case 'floor': {
        fx.sound('coin');
        fx.burst('sparkle', at);
        return;
      }
      case 'house': {
        fx.sound('score');
        fx.burst('confetti', { ...at, y: 4.2 });
        return;
      }
      case 'charge': {
        fx.sound('whoosh', { pitch: 1.6, volume: 0.5 });
        return;
      }
      case 'sneeze': {
        fx.sound('splash', { pitch: 0.7 });
        fx.burst('smoke', { ...at, y: 3 }, '#d9f2ff');
        fx.shake(0.25);
        return;
      }
      case 'crash': {
        fx.sound('fall', { volume: event.lost > 1 ? 1 : 0.5 });
        fx.burst('impact', at);
      }
    }
  }

  protected sync(dt: number, logic: KartenLogic): void {
    for (const table of logic.tables) this.syncOne(table, logic, dt);
  }

  private syncOne(me: CardHouse, logic: KartenLogic, dt: number): void {
    const site = this.sites.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!site || !figure) return;
    const now = logic.clock.time;
    const { calm, hand, house, nose, shaky, tents, x } = site;
    for (const [floor, row] of tents.entries()) {
      const shown = floor < me.floor ? row.length : floor === me.floor ? me.tents : 0;
      for (const [n, tent] of row.entries()) tent.setEnabled(n < shown);
    }
    house.rotation.z = Math.sin(now * 13 + me.slot) * me.wobble * 0.09;
    const tremor = logic.tremor(me);
    const wide = R.floors[me.floor] ?? 1;
    const spot = x + (Math.min(me.tents, wide - 1) - (wide - 1) / 2) * TENT;
    const waiting = me.sneezeAt !== null;
    // Gerade gelegt: Die Hand holt oben die nächste Karte.
    const away = now < me.readyAt ? 0.9 : 0;
    const y = TOP + (me.floor + 1) * FLOOR + 0.75 + away;
    hand.setEnabled(!this.over);
    hand.position.set(
      spot + Math.sin(now * 47) * tremor * 0.2,
      y + Math.cos(now * 39) * tremor * 0.13,
      -1.3,
    );
    hand.rotation.z = Math.sin(now * 43) * tremor * 0.35;
    const steady = tremor < CALM;
    for (const [ring, on] of [
      [calm, steady],
      [shaky, !steady],
    ] as const) {
      ring.setEnabled(on && !waiting && away === 0 && !this.over);
      ring.position.set(spot, y - 0.72, -1.3);
      ring.scaling.setAll(0.6 + tremor * 0.75);
    }
    nose.setEnabled(waiting && !this.over);
    const grow = me.sneezeAt === null ? 0 : 1 - (me.sneezeAt - now) / R.chargeS;
    nose.position.set(x + 0.9, 3.1, 0.2);
    nose.scaling.setAll(0.4 + grow);
    figure.place(x + 0.9, 1, Math.PI, waiting ? TOP + grow * 0.25 : TOP);
    figure.root.rotation.x = waiting ? -grow * 0.35 : 0;
    figure.show({ stunned: false, moving: false }, dt, this.over);
  }
}

export const kartenhaus: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kartenhaus(),
};
