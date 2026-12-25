/**
 * Absurde Waage (MG-143) – Ansicht: eine große Wippe von der Seite. Links und rechts liegen die
 * Dinge, dazwischen stehen die Figuren auf Feldern in Gelb, Orange und Rot (je weiter außen, desto
 * höher der Einsatz). Beim Kippen fliegt davon, wer auf der leichten Seite steht.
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
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { WaageBot } from './bot.ts';
import { ABSURDE_WAAGE_INFO as INFO } from './info.ts';
import { loadName, WAAGE_RULES as R, WaageLogic, type Guesser, type WaageEvent } from './logic.ts';

const STAGE = arenaLayout({ form: 'insel', halfX: 9.4, halfZ: 3, height: 0.5 });
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;
/** Höhe des Bretts über dem Boden und wo die Dinge liegen. */
const BOARD_Y = 1.9;
const LOAD_X = 7.1;
const TILT = 0.17;
const FLIGHT_S = 1.15;

const BOARD: readonly PropPart[] = [
  ['box', [17, 0.26, 3.4], '#c98b4f', [0, -0.13, 0], MATT],
  ...[-1, 1].flatMap((side): PropPart[] =>
    ['#ffe066', '#ffa94d', '#ff6b6b'].map((color, n): PropPart => {
      const from = R.stakes[n] ?? 0;
      const to = R.stakes[n + 1] ?? R.halfX + 0.4;
      return [
        'box',
        [to - from - 0.1, 0.05, 3.2],
        color,
        [(side * (from + to)) / 2, 0.02, 0],
        LACK,
      ];
    }),
  ),
];
const PIVOT: readonly PropPart[] = [
  ['cyl', [0.5, 2, 1.4], '#6b4428', [0, 1.05, 0], MATT],
  ['cyl', [0.5, 0.5, 3.5], '#ffd43b', [0, 1.62, 0], { ...LACK, rot: [Math.PI / 2] }],
];

const heap = (parts: (x: number, y: number, z: number, n: number) => PropPart[]): PropPart[] =>
  [
    [-0.75, 0, 0.2],
    [0, 0, -0.35],
    [0.75, 0, 0.2],
    [-0.38, 1, 0],
    [0.38, 1, 0],
    [0, 2, 0],
  ].flatMap(([x = 0, y = 0, z = 0], n) => parts(x, y, z, n));

/** Je Ding der Gewichtstabelle ein Bild, etwa 2,4 m breit, Unterkante bei 0. */
const SHAPES: Readonly<Record<string, readonly PropPart[]>> = {
  elefant: [
    ['ball', [2.1, 1.7, 1.6], '#9aa5b8', [0, 1.35, 0], MATT],
    ['ball', [1.05, 1.1, 1.1], '#9aa5b8', [-1.05, 1.75, 0], MATT],
    ['ball', [0.24, 0.95, 0.9], '#c4cbd8', [-0.75, 1.75, -0.55], MATT],
    ['cyl', [0.34, 0.2, 1.25], '#9aa5b8', [-1.55, 1.05, 0], { ...MATT, rot: [0, 0, -0.25] }],
    ['ball', [0.16], '#17121f', [-1.3, 1.95, -0.48], LACK],
    ...[-0.6, 0.6].map((x): PropPart => [
      'cyl',
      [0.5, 0.56, 0.9],
      '#9aa5b8',
      [x, 0.45, -0.4],
      MATT,
    ]),
    ...[-0.6, 0.6].map((x): PropPart => ['cyl', [0.5, 0.56, 0.9], '#9aa5b8', [x, 0.45, 0.4], MATT]),
  ],
  auto: [
    ['box', [2.7, 0.7, 1.4], '#e03131', [0, 0.65, 0], LACK],
    ['box', [1.5, 0.62, 1.25], '#a5d8ff', [0.1, 1.28, 0], LACK],
    ['box', [1.55, 0.12, 1.3], '#e03131', [0.1, 1.62, 0], LACK],
    ...[-0.82, 0.82].map((x): PropPart => {
      return ['cyl', [0.66, 0.66, 1.55], '#212529', [x, 0.33, 0], { ...LACK, rot: [Math.PI / 2] }];
    }),
  ],
  kuh: [
    ['ball', [1.9, 1.05, 1.05], '#ffffff', [0, 1.15, 0], MATT],
    ['ball', [0.75, 0.6, 0.3], '#2b2b33', [0.3, 1.3, -0.45], MATT],
    ['ball', [0.68, 0.62, 0.62], '#ffffff', [-1.1, 1.55, 0], MATT],
    ['ball', [0.36, 0.34, 0.5], '#ffb3c7', [-1.42, 1.42, 0], MATT],
    ['ball', [0.5, 0.3, 0.5], '#ffb3c7', [0.35, 0.66, 0], MATT],
    ...[-0.6, 0.6].map((x): PropPart => ['cyl', [0.22, 0.22, 0.8], '#ffffff', [x, 0.4, 0], MATT]),
    ['box', [0.12, 0.3, 0.8], '#ffe8a3', [-1.02, 1.9, 0], MATT],
  ],
  klavier: [
    ['box', [2.3, 1.7, 0.9], '#3b2413', [0, 0.95, 0.2], LACK],
    ['box', [2.2, 0.16, 0.6], '#ffffff', [0, 0.95, -0.45], LACK],
    ...[-0.75, -0.45, 0, 0.3, 0.6].map((x): PropPart => {
      return ['box', [0.12, 0.08, 0.36], '#17121f', [x, 1.06, -0.36], LACK];
    }),
  ],
  sofa: [
    ['box', [2.5, 0.6, 1.2], '#7048e8', [0, 0.45, 0], MATT],
    ['box', [2.5, 1, 0.4], '#7048e8', [0, 1, 0.45], MATT],
    ...[-1.15, 1.15].map((x): PropPart => ['box', [0.4, 0.95, 1.25], '#5f3dc4', [x, 0.6, 0], MATT]),
    ...[-0.48, 0.48].map((x): PropPart => [
      'box',
      [0.88, 0.2, 0.9],
      '#b197fc',
      [x, 0.84, -0.1],
      MATT,
    ]),
  ],
  fahrrad: [
    ...[-0.75, 0.75].map((x): PropPart => {
      return ['ring', [1.15, 0.12], '#212529', [x, 0.64, 0], { ...LACK, rot: [Math.PI / 2] }];
    }),
    ['cyl', [0.12, 0.12, 1.1], '#1c7ed6', [-0.1, 1.1, 0], { ...LACK, rot: [0, 0, 1.5] }],
    ['cyl', [0.12, 0.12, 0.95], '#1c7ed6', [0.55, 0.95, 0], { ...LACK, rot: [0, 0, 0.45] }],
    ['cyl', [0.12, 0.12, 0.95], '#1c7ed6', [-0.6, 0.95, 0], { ...LACK, rot: [0, 0, -0.35] }],
    ['box', [0.5, 0.12, 0.26], '#212529', [0.35, 1.42, 0], LACK],
    ['box', [0.12, 0.12, 0.8], '#212529', [-0.75, 1.42, 0], LACK],
  ],
  melone: heap((x, y, z) => [
    [
      'ball',
      [0.9, 0.74, 0.74],
      y === 1 ? '#69db7c' : '#2b8a3e',
      [x * 1.05, 0.38 + y * 0.58, z],
      LACK,
    ],
  ]),
  huhn: heap((x, y, z) => [
    ['ball', [0.62, 0.54, 0.5], '#ffffff', [x, 0.3 + y * 0.6, z], MATT],
    ['ball', [0.26, 0.3, 0.26], '#ffffff', [x - 0.24, 0.6 + y * 0.6, z], MATT],
    ['box', [0.2, 0.14, 0.1], '#ff6b00', [x - 0.42, 0.62 + y * 0.6, z], LACK],
  ]),
  banane: heap((x, y, z, n) => [
    [
      'cyl',
      [0.26, 0.3, 0.6],
      '#ffd43b',
      [x - 0.2, 0.26 + y * 0.42, z],
      { ...LACK, rot: [n * 0.3, 0, 1.1] },
    ],
    [
      'cyl',
      [0.3, 0.2, 0.5],
      '#ffd43b',
      [x + 0.24, 0.26 + y * 0.42, z],
      { ...LACK, rot: [n * 0.3, 0, 2] },
    ],
  ]),
  hamster: heap((x, y, z) => [
    ['ball', [0.66, 0.56, 0.56], '#f0a85a', [x, 0.3 + y * 0.5, z], MATT],
    ['ball', [0.3, 0.26, 0.2], '#ffffff', [x - 0.14, 0.26 + y * 0.5, z - 0.22], MATT],
    ['ball', [0.1], '#17121f', [x - 0.16, 0.42 + y * 0.5, z - 0.27], LACK],
  ]),
  ei: heap((x, y, z) => [
    ['ball', [0.46, 0.62, 0.46], '#ffe8cc', [x * 0.8, 0.32 + y * 0.48, z], LACK],
  ]),
  socke: heap((x, y, z, n) => [
    ['box', [0.3, 0.62, 0.26], n % 2 ? '#4dabf7' : '#ff8787', [x, 0.4 + y * 0.5, z], MATT],
    ['box', [0.56, 0.26, 0.26], n % 2 ? '#4dabf7' : '#ff8787', [x - 0.14, 0.14 + y * 0.5, z], MATT],
  ]),
  keks: heap((x, y, z, n) => [
    ['cyl', [0.78, 0.78, 0.18], '#c98b4f', [x, 0.12 + y * 0.26, z], { ...MATT, rot: [n * 0.05] }],
    ['cyl', [0.34, 0.34, 0.22], '#5c3a1e', [x, 0.13 + y * 0.26, z], MATT],
  ]),
};

class AbsurdeWaage extends KitMinigame<WaageLogic, WaageEvent> {
  private board: TransformNode | null = null;
  private readonly things = new Map<string, TransformNode>();
  private lean = 0;

  constructor() {
    super(INFO, 'waage', WaageLogic, WaageBot);
  }

  protected async build(stage: MinigameStage, _logic: WaageLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', STAGE, { zoom: 0.68, targetY: 2.7 });
    await buildArena(stage, STAGE, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'wippenfuss', PIVOT, 0, { y: STAGE.surfaceY - 0.4 });
    this.board = buildProp(stage, 'wippe', BOARD, 0, { y: BOARD_Y });
    for (const [id, parts] of Object.entries(SHAPES)) {
      await stage.pace();
      this.things.set(
        id,
        buildProp(stage, 'gewicht', parts, id, { parent: this.board, hidden: true }),
      );
    }
    for (const player of ctx.players) {
      await stage.pace();
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: WaageLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x);
    return null;
  }

  protected override status(slot: Slot, logic: WaageLogic) {
    const who = logic.guesser(slot);
    if (!who || !logic.loads) return undefined;
    if (logic.rounds.phase === 'loesen') {
      return who.gain === 0
        ? undefined
        : `${who.gain > 0 ? '+' : '−'}${String(Math.abs(who.gain))}`;
    }
    const stake = logic.stakeAt(who.x);
    return stake > 0 ? `setzt ${String(stake * logic.factor)}` : undefined;
  }

  protected override banner(logic: WaageLogic) {
    const { loads, rounds } = logic;
    if (!loads || rounds.phase === 'warten') return undefined;
    const [left, right] = loads;
    if (rounds.phase !== 'loesen') return `${loadName(left)} oder ${loadName(right)}?`;
    const heavy = logic.heavier < 0 ? left : right;
    return `${loadName(heavy)} ${heavy.count === 1 ? 'ist' : 'sind'} schwerer!`;
  }

  protected onEvent(event: WaageEvent, fx: Sdk.MinigameFx, logic: WaageLogic): void {
    if (event.type === 'phase') {
      if (event.phase === 'zeigen') fx.sound('bump', { volume: 0.5 });
      if (event.phase !== 'loesen') return;
      fx.sound('whoosh', { pitch: 0.7 });
      fx.burst('dust', { x: logic.heavier * LOAD_X, y: 1, z: -1 });
      return;
    }
    const { gain, stake, slot, side } = event.who;
    if (stake > 0 && side !== logic.heavier) fx.sound('fall', { volume: 0.4 });
    const at = this.figures.get(slot)?.root.position;
    if (gain <= 0 || !at) return;
    fx.burst('confetti', { x: at.x, y: at.y + 1.8, z: at.z }, this.figures.get(slot)?.player.color);
  }

  protected sync(dt: number, logic: WaageLogic): void {
    const { loads, rounds } = logic;
    const solving = rounds.phase === 'loesen' || rounds.phase === 'ende';
    const now = logic.clock.time;
    // Vor dem Kippen zittert das Brett nur ein wenig.
    const goal = solving ? -logic.heavier * TILT : Math.sin(now * 3) * 0.008;
    this.lean += (goal - this.lean) * Math.min(1, dt * (solving ? 9 : 5));
    if (this.board) this.board.rotation.z = this.lean;
    for (const [id, node] of this.things) {
      const side = loads?.findIndex(({ thing }) => thing.id === id) ?? -1;
      node.setEnabled(side >= 0);
      if (side < 0) continue;
      const drop = rounds.phase === 'zeigen' ? (1 - rounds.share(now)) ** 2 * 4 : 0;
      node.position.set(side === 0 ? -LOAD_X : LOAD_X, 0.03 + drop, 0);
    }
    for (const [index, who] of logic.guessers.entries()) this.place(who, index, logic, dt, solving);
  }

  private place(
    who: Guesser,
    index: number,
    logic: WaageLogic,
    dt: number,
    solving: boolean,
  ): void {
    const figure = this.figures.get(who.slot);
    const z = -1.2 + index * 0.75;
    const lost = solving && who.stake > 0 && who.side !== logic.heavier;
    const t = lost ? Math.min(1, logic.rounds.since(logic.clock.time) / FLIGHT_S) : 0;
    const ground = BOARD_Y + Math.sin(this.lean) * who.x;
    // Wer falsch steht, fliegt in hohem Bogen nach vorn auf den Teppich.
    const y = ground * (1 - t) + STAGE.surfaceY * t + 4 * 2.6 * t * (1 - t);
    const heading = Math.abs(who.stickX) > 0.15 && !solving ? (who.facing * Math.PI) / 2 : Math.PI;
    figure?.place(who.x + who.side * t * 0.8, z - t * (2.4 + z), heading, y);
    const moving = Math.abs(who.stickX) > 0.15 && !solving;
    figure?.show({ stunned: lost && t === 1, dashing: lost && t < 1, moving }, dt, this.over);
  }
}

export const absurdeWaage: Sdk.MinigameModule = {
  info: INFO,
  create: () => new AbsurdeWaage(),
};
