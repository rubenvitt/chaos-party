/**
 * Rezept-Reihenfolge (MG-098) – Ansicht: großer Topf in der Mitte eines Drehtellers, die Köche außen
 * herum, hinten die Rezepttafel. Zugedeckt zeigt die Tafel nur Deckel, erledigte Zutaten gehen
 * wieder auf. Die Klammer in Slot-Farbe zeigt, was gerade vor einem liegt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, flightShare, polar, throwArc } from '@chaos-party/minigame-kit';
import type { NodePool } from '@chaos-party/minigame-kit/babylon';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RezeptBot } from './bot.ts';
import { REZEPT_REIHENFOLGE_INFO as INFO } from './info.ts';
import { REZEPT_RULES as R, RezeptLogic, type RezeptEvent } from './logic.ts';

const TABLE = 3.5;
const KITCHEN = arenaLayout({ form: 'rund', radius: 6.1 });
const SEAT = 5.05;
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const BOARD = { x: 2.7, y: 4.3, z: 6.4, gap: 1.35 } as const;
const MOST = 6;

const TURNTABLE: readonly PropPart[] = [
  [
    'cyl',
    [TABLE * 2 + 1.7, TABLE * 2 + 1.5, 0.22],
    '#c98b4f',
    [0, 0.2, 0],
    { ...MATT, detail: 40 },
  ],
  ...[0, 1, 2, 3].map((n): PropPart => {
    // Helle Speichen, damit man die Drehung sieht.
    const rot = [0, (n * Math.PI) / 4 + Math.PI / 8, 0];
    return ['box', [TABLE * 2 + 1.5, 0.03, 0.1], '#f1cf9c', [0, 0.32, 0], { ...MATT, rot }];
  }),
];
const POT: readonly PropPart[] = [
  ['cyl', [2.9, 2.5, 1.7], '#c0392b', [0, 1.1, 0], { ...LACK, detail: 28 }],
  ['ring', [2.95, 0.22], '#f4f4f4', [0, 1.95, 0], { finish: 'metall', detail: 28 }],
  ['cyl', [2.7, 2.7, 0.06], '#f39c2d', [0, 1.82, 0], { finish: 'glanz', detail: 28 }],
];
const BUBBLE: readonly PropPart[] = [['ball', [0.4, 0.3, 0.4], '#ffc66b', [0, 0, 0], LACK]];
/** Acht Zutaten, jede mit eigener Farbe und eigener Form, etwa 0,9 m groß. */
const FOODS: readonly (readonly PropPart[])[] = [
  // Tomate
  [
    ['ball', [0.9, 0.78, 0.9], '#e0233d', [0, 0.4, 0], LACK],
    ['cyl', [0.42, 0.1, 0.12], '#2f8f4e', [0, 0.8, 0], { ...MATT, detail: 5 }],
  ],
  // Möhre
  [
    ['cyl', [0.44, 0.04, 1], '#ff8c1a', [0, 0.5, 0], LACK],
    ['ball', [0.5, 0.34, 0.5], '#3fae4a', [0, 1.05, 0], MATT],
  ],
  // Käse
  [['cyl', [1.05, 1.05, 0.55], '#ffd43b', [0, 0.32, 0], { ...MATT, detail: 3 }]],
  // Pilz
  [
    ['cyl', [0.34, 0.42, 0.55], '#fff1d6', [0, 0.28, 0], MATT],
    ['ball', [0.95, 0.55, 0.95], '#a8602c', [0, 0.65, 0], MATT],
  ],
  // Brokkoli
  [
    ['cyl', [0.3, 0.36, 0.5], '#9ccc65', [0, 0.25, 0], MATT],
    ['ball', [0.6], '#2e7d32', [-0.22, 0.68, 0], MATT],
    ['ball', [0.6], '#2e7d32', [0.22, 0.72, 0], MATT],
  ],
  // Aubergine
  [
    ['ball', [0.62, 1, 0.62], '#5b2a86', [0, 0.5, 0], LACK],
    ['cyl', [0.12, 0.4, 0.2], '#3fae4a', [0, 1, 0], MATT],
  ],
  // Ei
  [['ball', [0.64, 0.86, 0.64], '#ffffff', [0, 0.44, 0], LACK]],
  // Milch
  [
    ['box', [0.56, 0.72, 0.56], '#4dabf7', [0, 0.36, 0], LACK],
    ['cyl', [0.12, 0.78, 0.3], '#ffffff', [0, 0.87, 0], { ...LACK, detail: 4, rot: [0, 0.785] }],
  ],
];
const SLATE: readonly PropPart[] = [
  ['box', [BOARD.gap * MOST + 0.7, 2.1, 0.2], '#2d4a3e', [0, 0, 0.3], MATT],
  ['box', [BOARD.gap * MOST + 1, 0.22, 0.34], '#a8703c', [0, 1.1, 0.25], MATT],
  ['box', [BOARD.gap * MOST + 1, 0.22, 0.34], '#a8703c', [0, -1.1, 0.25], MATT],
  ['box', [0.24, 3.8, 0.24], '#a8703c', [-4.1, -2.8, 0.4], MATT],
  ['box', [0.24, 3.8, 0.24], '#a8703c', [4.1, -2.8, 0.4], MATT],
];
const LID: readonly PropPart[] = [
  ['cyl', [1.05, 1.05, 0.14], '#e9c48f', [0, 0, 0], { ...MATT, detail: 20, rot: [Math.PI / 2] }],
];
/** Klammer am Tellerrand vor dem Platz, offen zur Mitte (+z). */
const CLAMP: readonly PropPart[] = [
  ['box', [1.6, 0.14, 0.16], SLOT_COLOR, [0, 0, -0.62], { ...LACK, emissive: 0.3 }],
  ['box', [0.16, 0.14, 1.1], SLOT_COLOR, [-0.76, 0, -0.1], { ...LACK, emissive: 0.3 }],
  ['box', [0.16, 0.14, 1.1], SLOT_COLOR, [0.76, 0, -0.1], { ...LACK, emissive: 0.3 }],
];

class RezeptReihenfolge extends KitMinigame<RezeptLogic, RezeptEvent> {
  private table: TransformNode | null = null;
  private pot: TransformNode | null = null;
  private readonly foods: TransformNode[] = [];
  /** Zutaten in der Luft und an der Tafel. */
  private readonly extra: NodePool<TransformNode>[] = [];
  private readonly lids: TransformNode[] = [];
  private readonly bubbles: TransformNode[] = [];
  private boilUntil = -1;

  constructor() {
    super(INFO, 'rezept', RezeptLogic, RezeptBot);
  }

  protected async build(stage: MinigameStage, logic: RezeptLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', KITCHEN, { zoom: 0.84, targetY: 1.7 });
    await buildArena(stage, KITCHEN, { ort: 'kueche' });
    this.table = buildProp(stage, 'drehteller', TURNTABLE, 0);
    this.pot = buildProp(stage, 'suppentopf', POT, 0);
    for (let n = 0; n < 4; n++) this.bubbles.push(buildProp(stage, 'suppenblase', BUBBLE, n));
    buildProp(stage, 'rezeptzettel', SLATE, 0, { x: BOARD.x, y: BOARD.y, z: BOARD.z });
    for (const [kind, parts] of FOODS.entries()) {
      await stage.pace();
      this.foods.push(buildProp(stage, 'zutat', parts, kind));
      this.extra.push(await propPool(stage, 'rezeptzutat', parts, 1));
    }
    for (let n = 0; n < MOST; n++) this.lids.push(buildProp(stage, 'deckel', LID, n));
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const angle = logic.cook(slot)?.angle ?? 0;
      const at = polar(angle, TABLE);
      const turn = -angle - Math.PI / 2;
      buildProp(stage, 'klammer', CLAMP, slot, { ...at, y: 0.4, turn, slotColor });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RezeptLogic): RezeptEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.throwIn(slot) : null;
  }

  protected override status(slot: Slot, logic: RezeptLogic) {
    const cook = logic.cook(slot);
    return cook && logic.isWet(cook) ? 'bekleckert!' : undefined;
  }

  protected override banner(logic: RezeptLogic) {
    if (logic.showing) return 'Merkt euch das Rezept!';
    if (!logic.cooking) return undefined;
    return `Zutat ${logic.done + 1} von ${logic.recipe.length}`;
  }

  protected onEvent(event: RezeptEvent, fx: Sdk.MinigameFx, logic: RezeptLogic): void {
    const top = { x: 0, y: 2.2, z: 0 };
    switch (event.type) {
      case 'recipe': {
        fx.sound('pop');
        return;
      }
      case 'cover': {
        fx.sound('go');
        return;
      }
      case 'served':
        fx.sound('cheer');
        {
          fx.burst('confetti', top);
          return;
        }
      case 'throw': {
        fx.sound('whoosh', { volume: 0.4 });
        return;
      }
      case 'right':
        fx.sound('splash', { volume: 0.5 });
        fx.sound('score', { volume: 0.5, pitch: 0.9 + logic.done * 0.08 });
        {
          fx.burst('sparkle', top, this.figures.get(event.cook.slot)?.player.color);
          return;
        }
      case 'wrong':
        this.boilUntil = logic.clock.time + 0.8;
        fx.sound('buzz', { volume: 0.6 });
        fx.shake(0.15);
        {
          fx.burst('splash', top, '#f39c2d');
          return;
        }
      case 'splash': {
        const { x, z } = polar(event.cook.angle, SEAT);
        fx.sound('hit', { volume: 0.4 });
        fx.burst('splash', { x, y: 1.2, z }, '#f39c2d');
      }
    }
  }

  protected sync(dt: number, logic: RezeptLogic): void {
    const now = logic.clock.time;
    if (this.table) this.table.rotation.y = -logic.turn;
    for (const { goneUntil, kind } of logic.table) {
      const node = this.foods[kind];
      const { x, z } = polar(logic.angleOf(kind), TABLE);
      node?.position.set(x, 0.32, z);
      const grown = goneUntil > 0 ? Math.max(0, 1 - Math.max(0, goneUntil - now) / 0.3) : 1;
      node?.setEnabled(grown > 0);
      node?.scaling.setAll(Math.max(0.05, grown));
    }
    this.syncBoard(logic);
    const boils = now < this.boilUntil;
    if (this.pot) this.pot.rotation.z = boils ? Math.sin(now * 40) * 0.06 : 0;
    for (const [n, bubble] of this.bubbles.entries()) {
      const beat = (now * (boils ? 3 : 0.9) + n * 0.27) % 1;
      const { x, z } = polar(n * 2.1, 0.5 + (n % 2) * 0.4);
      bubble.position.set(x, 1.8 + beat * (boils ? 1.2 : 0.12), z);
      bubble.scaling.setAll(0.4 + beat * (boils ? 1.6 : 0.7));
    }
    for (const cook of logic.cooks) {
      const { x, z } = polar(cook.angle, SEAT);
      const figure = this.figures.get(cook.slot);
      figure?.place(x, z, Math.atan2(-x, -z));
      const throwing = now < cook.readyAt - R.waitS + 0.25;
      figure?.show({ stunned: logic.isWet(cook), dashing: throwing, moving: false }, dt, this.over);
    }
  }

  private syncBoard(logic: RezeptLogic): void {
    for (const pool of this.extra) pool.releaseAll();
    const { done, flights, recipe, showing } = logic;
    for (const [n, lid] of this.lids.entries()) {
      const kind = recipe[n];
      const x = BOARD.x + (n - (recipe.length - 1) / 2) * BOARD.gap;
      const open =
        kind !== undefined && (showing || n < done || this.over || (n === done && logic.hinted));
      lid.setEnabled(kind !== undefined && !open);
      lid.position.set(x, BOARD.y, BOARD.z);
      // Zugedecktes steht nicht in der Szene.
      if (open) this.extra[kind]?.acquire(n).position.set(x, BOARD.y - 0.5, BOARD.z - 0.2);
    }
    for (const flight of flights.list) {
      const cook = logic.cook(flight.slot);
      if (!cook) continue;
      const from = { ...polar(cook.angle, TABLE), y: 0.6 };
      const at = throwArc(from, { x: 0, y: 1.8, z: 0 }, flightShare(flight, logic.clock.time), 1.6);
      this.extra[flight.kind]?.acquire(100 + flight.id).position.set(at.x, at.y, at.z);
    }
  }
}

export const rezeptReihenfolge: Sdk.MinigameModule = {
  info: INFO,
  create: () => new RezeptReihenfolge(),
};
