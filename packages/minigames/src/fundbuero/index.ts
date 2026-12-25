/**
 * Fundbüro (MG-158) – Ansicht: langes Regal von vorn, darunter die vier Schalter. Jede Farbe hat am
 * Schild auch eine Punktzahl (1 bis 4). In der Sprechblase stehen nur Bilder: grauer Umriss für die
 * Sorte, Farbklecks mit Punkten, kleines Regal für das Brett. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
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
import { FundBot } from './bot.ts';
import { FUNDBUERO_INFO as INFO } from './info.ts';
import {
  CELLS,
  FUND_RULES as R,
  FundLogic,
  cellAt,
  colorOf,
  kindOf,
  type Clerk,
  type Clue,
  type FundEvent,
} from './logic.ts';

const LANE = 3.05;
const ROOM = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 3 });
/** Unterkante der untersten Fächer und Tiefe des Regals. */
const BASE = 2.75;
const WALL = 1.6;
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const UP = Math.PI / 2;
const WIDE = R.columns * R.cell;
const TALL = R.rows * R.cell;
const DARK = '#3b2f2a';

const COLORS = ['#ff6b6b', '#3bc9db', '#ffd43b', '#9775fa'] as const;
/** Sechs Sorten, jede ein einziges Material: Schirm, Teddy, Schlüssel, Hut, Buch, Pokal. */
const things = (color: string): readonly (readonly PropPart[])[] => [
  [
    ['cyl', [0.1, 0.92, 0.34], color, [0, 0.66, 0], LACK],
    ['box', [0.09, 0.6, 0.09], color, [0, 0.3, 0], LACK],
    ['box', [0.24, 0.09, 0.09], color, [0.09, 0.05, 0], LACK],
  ],
  [
    ['ball', [0.5, 0.5, 0.4], color, [0, 0.27, 0], LACK],
    ['ball', [0.4, 0.38, 0.36], color, [0, 0.63, 0], LACK],
    ['ball', [0.2], color, [-0.18, 0.84, 0], LACK],
    ['ball', [0.2], color, [0.18, 0.84, 0], LACK],
  ],
  [
    ['ring', [0.4, 0.13], color, [-0.28, 0.42, 0], { ...LACK, rot: [UP] }],
    ['box', [0.62, 0.13, 0.12], color, [0.2, 0.42, 0], LACK],
    ['box', [0.11, 0.24, 0.12], color, [0.44, 0.28, 0], LACK],
    ['box', [0.11, 0.18, 0.12], color, [0.22, 0.3, 0], LACK],
  ],
  [
    ['cyl', [0.98, 0.98, 0.09], color, [0, 0.16, 0], LACK],
    ['cyl', [0.5, 0.56, 0.52], color, [0, 0.44, 0], LACK],
  ],
  [
    ['box', [0.64, 0.8, 0.2], color, [0, 0.42, 0], LACK],
    ['box', [0.12, 0.86, 0.28], color, [-0.32, 0.42, 0], LACK],
  ],
  [
    ['cyl', [0.6, 0.3, 0.42], color, [0, 0.62, 0], LACK],
    ['cyl', [0.12, 0.12, 0.26], color, [0, 0.32, 0], LACK],
    ['cyl', [0.46, 0.5, 0.14], color, [0, 0.12, 0], LACK],
    ['ring', [0.86, 0.08], color, [0, 0.66, 0], { ...LACK, rot: [UP], scale: [1, 1, 0.5] }],
  ],
];
/** Punkte auf dem Schild: eins bis vier, je Farbe. */
const dots = (
  count: number,
  wide: number,
  size: number,
  [y, z]: readonly [number, number] = [0, -0.05],
): readonly PropPart[] =>
  Array.from({ length: count }, (_, n): PropPart => {
    const at = [(n - (count - 1) / 2) * wide, y, z];
    return ['cyl', [size, size, 0.05], DARK, at, { ...MATT, rot: [UP] }];
  });
const SHELF: readonly PropPart[] = [
  ['box', [WIDE + 0.3, TALL + 0.3, 0.1], '#8a5a3c', [0, TALL / 2, 0.5], MATT],
  ...Array.from({ length: R.rows + 1 }, (_, n): PropPart => {
    return ['box', [WIDE + 0.3, 0.12, 0.95], '#c98b4f', [0, n * R.cell, 0], MATT];
  }),
  ...Array.from({ length: R.columns + 1 }, (_, n): PropPart => {
    const at = [(n - R.columns / 2) * R.cell, TALL / 2, 0];
    return ['box', [0.1, TALL, 0.9], '#c98b4f', at, MATT];
  }),
];
/** Pfosten, damit das Regal nicht schwebt. */
const POSTS: readonly PropPart[] = [-1, -0.34, 0.34, 1].map((side): PropPart => {
  const at = [(side * WIDE) / 2, BASE / 2, 0.3];
  return ['box', [0.24, BASE, 0.3], '#8a5a3c', at, MATT];
});
const DESK: readonly PropPart[] = [
  ['box', [2.7, 0.75, 0.6], SLOT_COLOR, [0, 0.38, 0], LACK],
  ['box', [2.8, 0.1, 0.72], '#fffdf5', [0, 0.8, 0], LACK],
];
const BUBBLE: readonly PropPart[] = [
  ['box', [2, 0.86, 0.05], SLOT_COLOR, [0, 0, 0.06], LACK],
  ['box', [1.9, 0.76, 0.05], '#fffdf5', [0, 0, 0.02], { ...MATT, emissive: 0.3 }],
];
/** Kleines Regal in der Blase, das gemeinte Brett leuchtet. */
const board = (row: number): readonly PropPart[] =>
  [0, 1, 2].map((n): PropPart => {
    const [color, glow] = n === row ? ['#2fb344', 0.5] : ['#d9c7ae', 0.1];
    return [
      'box',
      [0.5, 0.15, 0.06],
      color,
      [0, (n - 1) * 0.21, -0.04],
      { ...LACK, emissive: glow },
    ];
  });
/** Noch unbekannt: ein graues Kästchen, das B aufdeckt. */
const HIDDEN: readonly PropPart[] = [['box', [0.46, 0.46, 0.06], '#c9beb0', [0, 0, -0.04], MATT]];

interface Desk {
  readonly x: number;
  readonly bubble: TransformNode;
  readonly cross: TransformNode;
  /** Bilder in der Blase: Sorte, Farbe, Brett, verdeckt (je Platz der Reihe). */
  readonly kinds: readonly TransformNode[];
  readonly colors: readonly TransformNode[];
  readonly boards: readonly TransformNode[];
  readonly hidden: readonly TransformNode[];
}

class Fundbuero extends KitMinigame<FundLogic, FundEvent> {
  private readonly items: TransformNode[] = [];
  private readonly desks = new Map<Slot, Desk>();

  constructor() {
    super(INFO, 'fund', FundLogic, FundBot);
  }

  protected async build(stage: MinigameStage, _logic: FundLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ROOM, {
      position: { x: 0, y: 5.4, z: -15.6 },
      target: { x: 0, y: 3.15, z: 0 },
    });
    await buildArena(stage, ROOM, { ort: 'dachboden', kulisse: true });
    buildProp(stage, 'fundregal', SHELF, 0, { y: BASE, z: WALL, compact: true });
    buildProp(stage, 'regalpfosten', POSTS, 0, { z: WALL, compact: true });
    for (let item = 0; item < CELLS; item++) {
      const color = COLORS[colorOf(item)] ?? COLORS[0];
      // Das Schild mit den Punkten hängt am Ding und zieht mit um.
      const tag = dots(colorOf(item) + 1, 0.17, 0.12, [-0.07, -0.47]);
      const parts = [...(things(color)[kindOf(item)] ?? []), ...tag];
      await stage.pace();
      this.items.push(buildProp(stage, 'fundstueck', parts, item, { compact: true }));
    }
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'schalter', DESK, slot, { x, z: -1.9, slotColor });
      const bubble = buildProp(stage, 'sprechblase', BUBBLE, slot, {
        ...{ x: x + 0.42, y: 1.62, z: -1.9, slotColor },
      });
      const inside = { parent: bubble, hidden: true, compact: true };
      const pictures = async (list: readonly (readonly PropPart[])[], role: string, scale = 1) => {
        const nodes: TransformNode[] = [];
        for (const [n, parts] of list.entries()) {
          nodes.push(buildProp(stage, role, parts, `${slot}-${n}`, { ...inside, scale }));
        }
        await stage.pace();
        return nodes;
      };
      const blobs = COLORS.map((color, n): readonly PropPart[] => [
        ['cyl', [0.58, 0.58, 0.06], color, [0, 0, -0.02], { ...LACK, rot: [UP] }],
        ...dots(n + 1, 0.13, 0.1),
      ]);
      this.desks.set(slot, {
        x,
        bubble,
        cross: buildCrosshair(stage, player, { size: 1.15 }),
        kinds: await pictures(things('#7d8590'), 'merkmal-sorte', 0.62),
        colors: await pictures(blobs, 'merkmal-farbe'),
        boards: await pictures([0, 1, 2].map(board), 'merkmal-brett'),
        hidden: await pictures([HIDDEN, HIDDEN], 'merkmal-offen'),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 1.95 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FundLogic): FundEvent | null {
    if (input.type === 'move') return logic.steer(slot, input.x, input.y);
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.grab(slot) : logic.ask(slot);
  }

  protected override status(slot: Slot, logic: FundLogic) {
    const clerk = logic.clerk(slot);
    return clerk ? `(jetzt +${R.tips[clerk.known - 1] ?? 0})` : undefined;
  }

  protected onEvent(event: FundEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'tidy') {
      fx.sound('whoosh', { volume: 0.4, pitch: 0.8 });
      return;
    }
    const cell = cellAt(event.cell);
    const at = { x: cell.x, y: BASE + cell.y + R.cell / 2, z: WALL - 0.8 };
    switch (event.type) {
      case 'ask':
        fx.sound('tick', { pitch: 1.4 });
        return;
      case 'found':
        fx.sound('coin', { pitch: 0.8 + event.points * 0.05 });
        fx.burst(event.points >= R.tips[0] ? 'confetti' : 'sparkle', at);
        return;
      case 'wrong':
        fx.sound('buzz', { volume: 0.5 });
        fx.burst('smoke', at);
    }
  }

  protected sync(dt: number, logic: FundLogic): void {
    const now = logic.clock.time;
    const { swap } = logic;
    const share = swap ? Math.min(1, (now - swap.at) / R.tidyMoveS) : 1;
    for (const [cell, item] of logic.shelf.entries()) {
      const { x, y } = cellAt(cell);
      const column = cell % R.columns;
      const moved = swap && share < 1 && (column === swap.a || column === swap.b);
      const from = moved ? cellAt(column === swap.a ? swap.b : swap.a).x : x;
      // Umräumen: Die beiden Spalten kreuzen sich vor dem Regal, eine weiter vorn.
      const out = moved ? Math.sin(share * Math.PI) * (column === swap.a ? 1.5 : 0.9) : 0;
      this.items[item]?.position.set(from + (x - from) * share, BASE + y + 0.2, WALL - out);
    }
    for (const clerk of logic.clerks) this.syncClerk(clerk, now, dt);
  }

  private syncClerk(clerk: Clerk, now: number, dt: number): void {
    const { hand, readyAt, slot, sulkedAt } = clerk;
    const desk = this.desks.get(slot);
    if (!desk) return;
    const { cross, x } = desk;
    cross.position.set(hand.x, BASE + hand.y + R.cell / 2, WALL - 0.95);
    const sulks = now - sulkedAt < R.sulkS;
    cross.scaling.setAll(sulks ? 0.8 + Math.sin(now * 30) * 0.08 : 1);
    this.syncBubble(clerk, desk, sulks || now >= readyAt);
    const figure = this.figures.get(slot);
    figure?.place(x - 0.95, -1.35, Math.PI, 0.35);
    figure?.show({ stunned: sulks, moving: false }, dt, this.over);
  }

  private syncBubble(clerk: Clerk, desk: Desk, visible: boolean): void {
    const { boards, bubble, colors, hidden, kinds } = desk;
    bubble.setEnabled(visible);
    for (const node of [...kinds, ...colors, ...boards, ...hidden]) node.setEnabled(false);
    const home = this.logic?.shelf.indexOf(clerk.want) ?? 0;
    const pictureOf = (clue: Clue) => {
      if (clue === 'sorte') return kinds[kindOf(clerk.want)];
      if (clue === 'farbe') return colors[colorOf(clerk.want)];
      return boards[Math.floor(home / R.columns)];
    };
    for (const [n, clue] of clerk.clues.entries()) {
      const node = n < clerk.known ? pictureOf(clue) : hidden[n - 1];
      node?.setEnabled(true);
      const low = clue === 'sorte' && n < clerk.known ? -0.28 : 0;
      node?.position.set((n - 1) * 0.62, low, -0.06);
    }
  }
}

export const fundbuero: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Fundbuero(),
};
