/**
 * Rasenmäher-Muster (MG-122) – Ansicht: Wiese von oben. Hohes Gras sind Büschel, ein gemähtes Feld
 * trägt die Platte des Slots (Farbe und Symbol) und wächst wieder zu. Jede Figur sitzt auf einem
 * Aufsitzmäher; ab der doppelten Bahn stiebt das Gras. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  TerritoryView,
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { MowBot } from './bot.ts';
import { RASENMAEHER_MUSTER_INFO as INFO } from './info.ts';
import { DIRS, LAWN, MOW_ARENA, MowLogic, laneValue, type MowEvent } from './logic.ts';

const MATT = { finish: 'matt', detail: 8 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
/** Sitzhöhe der Figur auf dem Mäher. */
const SEAT = 0.42;

/** Grasbüschel: ein paar schiefe Halme aus einem Stück. */
const TUFT: readonly PropPart[] = [
  [-0.3, -0.28, 0.2],
  [0.05, -0.34, -0.15],
  [0.33, -0.2, -0.25],
  [-0.34, 0.1, 0.3],
  [0, 0.04, 0],
  [0.32, 0.16, -0.2],
  [-0.16, 0.36, 0.1],
  [0.2, 0.38, -0.1],
].map(([x = 0, z = 0, lean = 0]): PropPart => {
  return [
    'cyl',
    [0.02, 0.3, 0.52],
    '#3f9a34',
    [x, 0.26, z],
    { ...MATT, detail: 5, rot: [0, 0, lean] },
  ];
});
/** Zwei Büschel nebeneinander als ein Mesh: So kostet hohes Gras halb so viele Zeichenaufrufe. */
const TUFTS: readonly PropPart[] = [-0.5, 0.5].flatMap((dx) =>
  TUFT.map(([kind, size, color, [x = 0, y = 0, z = 0] = [], more = {}]): PropPart => {
    return [kind, size, color, [x + dx, y, z * Math.sign(dx)], more];
  }),
);
const MOWER: readonly PropPart[] = [
  ['box', [0.86, 0.18, 1.1], '#3b3b44', [0, 0.16, 0], MATT],
  ['box', [0.62, 0.34, 0.5], SLOT_COLOR, [0, 0.4, 0.42], LACK],
  ['box', [0.56, 0.12, 0.5], SLOT_COLOR, [0, 0.33, -0.25], LACK],
  ...[-1, 1].flatMap((side): PropPart[] => [
    [
      'cyl',
      [0.44, 0.44, 0.16],
      '#22222a',
      [side * 0.46, 0.22, -0.32],
      { ...MATT, detail: 14, rot: [0, 0, Math.PI / 2] },
    ],
    [
      'cyl',
      [0.3, 0.3, 0.14],
      '#22222a',
      [side * 0.42, 0.15, 0.42],
      { ...MATT, detail: 14, rot: [0, 0, Math.PI / 2] },
    ],
  ]),
  ['ring', [0.34, 0.06], '#22222a', [0, 0.72, 0.2], { ...MATT, detail: 14, rot: [-0.7] }],
];
const STONE: readonly PropPart[] = [
  ['ball', [0.92, 0.7, 0.8], '#8f98a3', [0, 0.22, 0], MATT],
  ['ball', [0.5, 0.42, 0.46], '#b7bec7', [0.22, 0.42, -0.12], MATT],
];
const CRACK: readonly PropPart[] = [
  ['disc', [1.05], '#6b4428', [0, 0.07, 0], { detail: 16 }],
  ['ball', [0.42, 0.22, 0.42], '#8a5a3c', [0, 0.1, 0], MATT],
];
const HILL: readonly PropPart[] = [
  ['cyl', [0.24, 1, 0.5], '#6b4428', [0, 0.25, 0], { ...MATT, detail: 12 }],
  ['ball', [0.36, 0.42, 0.36], '#4a4350', [0, 0.56, 0], MATT],
  ['ball', [0.12], '#ff9fb0', [0, 0.6, -0.18], MATT],
];

class RasenmaeherMuster extends KitMinigame<MowLogic, MowEvent> {
  private readonly mowers = new Map<Slot, TransformNode>();
  private lawn: TerritoryView | null = null;
  private tufts: NodePool<TransformNode> | null = null;
  private pairs: NodePool<TransformNode> | null = null;
  private cracks: NodePool<TransformNode> | null = null;
  private hills: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'maeher', MowLogic, MowBot);
  }

  protected async build(stage: MinigameStage, logic: MowLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', MOW_ARENA, { zoom: 0.8 });
    await buildArena(stage, MOW_ARENA, { ort: 'garten', kulisse: true });
    const { players } = ctx;
    const cells = LAWN.where(() => true).map((cell) => LAWN.center(cell));
    this.lawn = await TerritoryView.create(stage, { role: 'gemaeht', cells, players, y: 0.05 });
    this.tufts = await mergedPool(stage, 'gras', TUFT, Math.ceil(LAWN.size / 2));
    this.pairs = await mergedPool(stage, 'graspaar', TUFTS, Math.floor(LAWN.size / 2));
    for (const cell of logic.stones) buildProp(stage, 'stein', STONE, cell, LAWN.center(cell));
    this.cracks = await propPool(stage, 'maulwurfswarnung', CRACK, 2);
    this.hills = await propPool(stage, 'maulwurfshuegel', HILL, 3);
    for (const player of players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.mowers.set(slot, buildProp(stage, 'maeher', MOWER, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: MowLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: MowLogic) {
    const mower = logic.mower(slot);
    if (!mower) return undefined;
    if (logic.clock.time < mower.stallUntil) return 'stottert';
    const value = laneValue(mower.streak + 1);
    return value > 1 ? `Bahn zählt ×${value}` : undefined;
  }

  protected onEvent(event: MowEvent, fx: Sdk.MinigameFx): void {
    const { x, z } = LAWN.center(event.cell);
    if (event.type === 'mow') {
      const { points } = event;
      fx.sound('tick', { volume: 0.12 + points * 0.08, pitch: 0.7 + points * 0.25 });
      if (points > 1) fx.burst('dust', { x, y: 0.4, z }, '#8ee06a');
    } else if (event.type === 'crash') {
      fx.sound('bump');
      fx.burst('impact', { x, y: 0.5, z });
      fx.shake(0.15);
    } else {
      fx.sound(event.phase === 'up' ? 'pop' : 'buzz', { volume: 0.4, pitch: 0.7 });
      fx.burst('dust', { x, y: 0.2, z }, '#8a5a3c');
    }
  }

  protected sync(dt: number, logic: MowLogic): void {
    const now = logic.clock.time;
    this.lawn?.sync(logic.lawn.owners);
    this.syncGrass(logic);
    this.cracks?.recycle();
    this.hills?.recycle();
    for (const mole of logic.moles) {
      const { x, z } = LAWN.center(mole.cell);
      const node = (mole.up ? this.hills : this.cracks)?.acquire(mole.cell);
      node?.position.set(x, 0, z);
      if (!mole.up) node?.scaling.setAll(0.8 + 0.25 * Math.abs(Math.sin(now * 9)));
    }
    this.cracks?.sweep();
    this.hills?.sweep();
    for (const mower of logic.mowers) {
      const { x, z } = logic.place(mower);
      const dir = DIRS[mower.dir] ?? DIRS[0];
      const stalled = now < mower.stallUntil;
      const heading = Math.atan2(dir.x, dir.z) + (stalled ? Math.sin(now * 40) * 0.12 : 0);
      const node = this.mowers.get(mower.slot);
      node?.position.set(x, 0, z);
      if (node) node.rotation.y = heading;
      const figure = this.figures.get(mower.slot);
      const back = 0.22;
      figure?.place(x - Math.sin(heading) * back, z - Math.cos(heading) * back, heading, SEAT);
      figure?.show({ stunned: stalled, moving: false }, dt, this.over);
    }
  }

  /** Hohes Gras: wo zwei Nachbarn stehen, ein Paar, sonst ein einzelnes Büschel. */
  private syncGrass(logic: MowLogic): void {
    const grassy = (cell: number) => logic.tall(cell) && !logic.solid(cell);
    this.tufts?.recycle();
    this.pairs?.recycle();
    for (let cell = 0; cell < LAWN.size; cell++) {
      if (!grassy(cell)) continue;
      const { x, z } = LAWN.center(cell);
      const twin = LAWN.step(cell, 1, 0);
      if (cell % 2 === 0 && twin !== null && grassy(twin)) {
        this.pairs?.acquire(cell).position.set(x + 0.5, 0, z);
        cell++;
        continue;
      }
      const tuft = this.tufts?.acquire(cell);
      tuft?.position.set(x, 0, z);
      if (tuft) tuft.rotation.y = (cell % 4) * (Math.PI / 2);
    }
    this.tufts?.sweep();
    this.pairs?.sweep();
  }
}

export const rasenmaeherMuster: Sdk.MinigameModule = {
  info: INFO,
  create: () => new RasenmaeherMuster(),
};
