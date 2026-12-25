/**
 * Wendefliesen (MG-125) – Ansicht: Badezimmerboden schräg von vorn. Neutrale Fliesen sind weiß,
 * eine umgedrehte zeigt Farbe und Symbol des Slots und klappt dabei sichtbar um. Eingerastete
 * liegen erhöht auf einem dunklen Rahmen. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  KitMinigame,
  SlotFigure,
  TerritoryView,
  buildArena,
  createCamera,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { FliesenBot } from './bot.ts';
import { WENDEFLIESEN_INFO as INFO } from './info.ts';
import {
  FLIESEN,
  FLIESEN_ARENA as ARENA,
  FLIESEN_RULES as R,
  FliesenLogic,
  type FliesenEvent,
  type Hopper,
} from './logic.ts';

const TOP = ARENA.surfaceY + 0.05;
const TILE_Y = TOP + 0.09;
/** So lange dauert das Umklappen im Bild. */
const FLIP_S = 0.22;
const HOP_HEIGHT = 0.75;

/** Die hellen Fliesen darunter bewegen sich nie: zusammen ein Mesh. */
const TILES: readonly PropPart[] = Array.from({ length: FLIESEN.size }, (_, cell): PropPart => {
  const { x, z } = FLIESEN.center(cell);
  return ['box', [0.92, 0.08, 0.92], '#f4f8fb', [x, 0.04, z], { finish: 'glanz' }];
});
const FRAME: readonly PropPart[] = [
  ['box', [1, 0.14, 1], '#2f3a5f', [0, 0.07, 0], { finish: 'lack' }],
];

class Wendefliesen extends KitMinigame<FliesenLogic, FliesenEvent> {
  private floor: TerritoryView | null = null;
  private frames: NodePool<TransformNode> | null = null;
  /** Fliesen, die gerade umklappen, und seit wann. */
  private readonly flips = new Map<number, number>();

  constructor() {
    super(INFO, 'fliesen', FliesenLogic, FliesenBot);
  }

  protected async build(stage: MinigameStage, _logic: FliesenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.84 });
    await buildArena(stage, ARENA, { ort: 'bad', kulisse: true });
    const { players } = ctx;
    const cells = FLIESEN.where(() => true).map((cell) => FLIESEN.center(cell));
    const plates = { role: 'fliese', cells, players, y: TILE_Y, size: 0.92 };
    this.floor = await TerritoryView.create(stage, { ...plates, material: { finish: 'lack' } });
    const tiles = await mergedPool(stage, 'wendefliese', TILES, 1);
    tiles.acquire(0).position.y = TOP;
    this.frames = await mergedPool(stage, 'fliesenrahmen', FRAME, 24);
    for (const player of players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FliesenLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override banner(logic: FliesenLogic) {
    if (logic.pausing) return `Runde ${logic.round + 1} ist vorbei!`;
    return logic.weight > 1 ? 'Letzte Runde zählt doppelt!' : undefined;
  }

  protected onEvent(event: FliesenEvent, fx: Sdk.MinigameFx, logic: FliesenLogic): void {
    if (event.type === 'flip') {
      const { x, z } = FLIESEN.center(event.cell);
      const own = logic.floor.at(event.cell) === event.slot;
      fx.sound(own ? 'pop' : 'tick', { volume: 0.4, pitch: event.stolen ? 1.35 : 1 });
      if (event.stolen) fx.burst('dust', { x, y: TILE_Y, z });
    } else if (event.type === 'lock') {
      fx.sound('coin');
      for (const cell of event.cells) {
        const { x, z } = FLIESEN.center(cell);
        fx.burst('sparkle', { x, y: TILE_Y + 0.3, z }, '#ffd43b');
      }
    } else fx.sound(event.phase === 'end' ? 'score' : 'go', { volume: 0.7 });
  }

  protected sync(dt: number, logic: FliesenLogic): void {
    const now = logic.clock.time;
    for (const cell of this.floor?.sync(logic.floor.owners) ?? []) this.flips.set(cell, now);
    for (const [cell, since] of this.flips) {
      const done = Math.min(1, (now - since) / FLIP_S);
      const plate = this.floor?.plate(cell);
      // Um die Mittelachse gedreht: von der Kante (schmal) bis ganz aufgeklappt.
      if (plate) plate.scaling.x = Math.max(0.05, Math.sin((done * Math.PI) / 2));
      if (done >= 1) this.flips.delete(cell);
    }
    this.frames?.recycle();
    for (const [cell, locked] of logic.locked.entries()) {
      const { x, z } = FLIESEN.center(cell);
      if (locked) this.frames?.acquire(cell).position.set(x, TOP, z);
      const plate = this.floor?.plate(cell);
      if (plate) plate.position.y = TILE_Y + (locked ? 0.07 : 0);
    }
    this.frames?.sweep();
    for (const hopper of logic.hoppers) this.syncHopper(hopper, now, dt);
  }

  private syncHopper(hopper: Hopper, now: number, dt: number): void {
    const from = FLIESEN.center(hopper.from);
    const to = FLIESEN.center(hopper.cell);
    const left = Math.max(0, Math.min(1, (hopper.landAt - now) / R.hopS));
    const way = 1 - left;
    const y = TILE_Y + Math.sin(way * Math.PI) * HOP_HEIGHT;
    const figure = this.figures.get(hopper.slot);
    const x = from.x + (to.x - from.x) * way;
    figure?.place(x, from.z + (to.z - from.z) * way, hopper.heading, y);
    figure?.show({ stunned: false, dashing: left > 0, moving: false }, dt, this.over);
  }
}

export const wendefliesen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Wendefliesen(),
};
