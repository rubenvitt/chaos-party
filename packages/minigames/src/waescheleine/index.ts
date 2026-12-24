/**
 * Wäscheleine im Wind (MG-035) – Ansicht: von der Seite, eine Leine je Person übereinander. Die
 * Wäsche flattert von rechts heran, die Klammer hängt vor der Figur. Windsack und Pusteblumen
 * zeigen, wie stark es gerade weht.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LeineBot } from './bot.ts';
import { WAESCHELEINE_INFO as INFO } from './info.ts';
import {
  LEINE_RULES as R,
  LeineLogic,
  type LeineEvent,
  type Kind,
  type Peg,
  type Piece,
} from './logic.ts';

const YARD = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: 2.6, length: 4 });
/** Höhenabstand der Leinen, Höhe der untersten, Platz der Klammer. */
const RISE = 2.1;
const LOW = 1.75;
const PEG_X = -3;
/** Meter auf der Leine → Meter im Bild. */
const SCALE = 1.35;
const ROPE = '#fff6e0';
const WOOD = '#c98b4f';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 12 } as const;

const CLOTHES: Readonly<Record<Kind, readonly PropPart[]>> = {
  socke: [
    ['box', [0.32, 0.6, 0.14], '#ff8a3d', [0, -0.36, 0], MATT],
    ['box', [0.56, 0.28, 0.14], '#ff8a3d', [0.12, -0.72, 0], MATT],
    ['box', [0.34, 0.12, 0.16], '#ffffff', [0, -0.16, 0], MATT],
  ],
  hemd: [
    ['box', [0.72, 0.86, 0.12], '#4dabf7', [0, -0.5, 0], MATT],
    ['box', [1.16, 0.3, 0.12], '#4dabf7', [0, -0.24, 0], MATT],
    ['box', [0.06, 0.8, 0.14], '#ffffff', [0, -0.5, 0], MATT],
  ],
  laken: [
    ['box', [1.5, 1.15, 0.08], '#ffffff', [0, -0.64, 0], { ...MATT, emissive: 0.15 }],
    ['box', [1.5, 0.16, 0.1], '#ffc21f', [0, -1.05, 0], LACK],
    ['box', [1.5, 0.1, 0.1], '#ffc21f', [0, -0.18, 0], LACK],
  ],
};
const ROW: readonly PropPart[] = [
  ['cyl', [0.05, 0.05, 11.6], ROPE, [1.4, 0, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  // Brett, auf dem die Figur steht.
  ['box', [1.7, 0.14, 1], WOOD, [PEG_X - 1.25, -1.62, 0], MATT],
  // Marke unter der Klammer: hier muss die Wäsche sein.
  ['box', [0.07, 1.3, 0.05], SLOT_COLOR, [PEG_X, -0.7, 0.3], { ...LACK, emissive: 0.5 }],
];
/** Klammer mit offenem Maul nach unten; zugeschnappt wird sie schmaler. */
const PEG: readonly PropPart[] = [
  ['box', [0.16, 0.74, 0.24], SLOT_COLOR, [-0.15, 0.2, 0], { ...LACK, rot: [0, 0, -0.18] }],
  ['box', [0.16, 0.74, 0.24], SLOT_COLOR, [0.15, 0.2, 0], { ...LACK, rot: [0, 0, 0.18] }],
  ['ring', [0.28, 0.08], '#c9ced6', [0, 0.26, -0.12], { finish: 'metall', rot: [Math.PI / 2] }],
];
/** Windsack, zeigt nach −X (Windrichtung), Ursprung am Mast. */
const SOCK: readonly PropPart[] = [0, 1, 2, 3].map((n): PropPart => {
  const width = 0.62 - n * 0.1;
  const color = n % 2 ? '#ffffff' : '#e0233d';
  const at = [-0.25 - n * 0.42, 0, 0];
  return ['cyl', [width, width + 0.1, 0.42], color, at, { ...LACK, rot: [0, 0, Math.PI / 2] }];
});

class Waescheleine extends KitMinigame<LeineLogic, LeineEvent> {
  private pools: Record<Kind, NodePool<TransformNode>> | null = null;
  private windsock: TransformNode | null = null;
  private readonly pegs = new Map<Slot, TransformNode>();
  private readonly shown = new Map<number, Kind>();

  constructor() {
    super(INFO, 'leine', LeineLogic, LeineBot);
  }

  protected async build(stage: MinigameStage, logic: LeineLogic, ctx: Sdk.MinigameContext) {
    const count = ctx.players.length;
    const top = LOW + (count - 1) * RISE + 1.2;
    const { camera } = createCamera(stage, 'seite', YARD, {
      zoom: 0.62 + count * 0.085,
      targetY: top / 2 + 0.7,
    });
    // Die Figuren links rücken neben die Punktetafel.
    camera.target.x = -1.1;
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    const posts: readonly PropPart[] = [-5.4, 7].map((x): PropPart => {
      return ['cyl', [0.24, 0.3, top], WOOD, [x, top / 2, 0.4], MATT];
    });
    buildParts(stage, stage.node('pfosten'), posts, 'pfosten', 0);
    this.windsock = buildProp(stage, 'windsack', SOCK, 0, { x: 7, y: top + 0.2, z: 0.2 });
    await stage.pace();
    this.pools = {
      socke: await propPool(stage, 'socke', CLOTHES.socke, count * 2),
      hemd: await propPool(stage, 'hemd', CLOTHES.hemd, count * 2),
      laken: await propPool(stage, 'laken', CLOTHES.laken, count),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const y = this.line(slot, logic);
      const row = stage.node('waescheleine');
      row.position.y = y;
      buildParts(stage, row, ROW, 'waescheleine', slot, slotColor);
      this.pegs.set(slot, buildProp(stage, 'klammer', PEG, slot, { x: PEG_X, y, slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 1.3 }));
    }
  }

  /** Höhe der Leine: die erste Person hängt oben. */
  private line(slot: Slot, logic: LeineLogic): number {
    return LOW + (logic.slots.length - 1 - logic.slots.indexOf(slot)) * RISE;
  }

  protected input(slot: Slot, input: MinigameInput, logic: LeineLogic): LeineEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.clip(slot) : null;
  }

  protected override banner(logic: LeineLogic) {
    return logic.wind > 1 ? 'Böe!' : logic.wind < 1 ? 'Flaute …' : undefined;
  }

  protected onEvent(event: LeineEvent, fx: Sdk.MinigameFx, logic: LeineLogic): void {
    switch (event.type) {
      case 'gust': {
        fx.sound('whoosh', { volume: 0.6, pitch: 0.5 + event.wind * 0.5 });
        return;
      }
      case 'clip': {
        const perfect = event.grade === 'perfect';
        fx.sound(event.piece.kind === 'laken' ? 'coin' : 'pop', { pitch: perfect ? 1.3 : 1 });
        const at = { x: PEG_X, y: this.line(event.slot, logic) - 0.4, z: -0.3 };
        fx.burst(perfect ? 'stars' : 'sparkle', at);
        return;
      }
      case 'empty':
        fx.sound('hit', { volume: 0.25, pitch: 1.6 });
    }
  }

  protected sync(dt: number, logic: LeineLogic): void {
    const now = logic.clock.time;
    if (this.windsock) {
      // Flaute hängt, Böe steht waagrecht.
      const goal = 1.1 - Math.min(1, (logic.wind - 0.5) / 0.9);
      const { rotation } = this.windsock;
      rotation.z +=
        (goal + Math.sin(now * 9) * 0.06 * logic.wind - rotation.z) * Math.min(1, dt * 6);
    }
    const live = new Set<number>();
    for (const peg of logic.pegs) {
      const y = this.line(peg.slot, logic);
      for (const piece of logic.pieces) this.syncPiece(peg, piece, y, logic, live);
      this.syncPeg(peg, y, now, dt);
    }
    for (const [key, kind] of this.shown) {
      if (live.has(key)) continue;
      this.pools?.[kind].release(key);
      this.shown.delete(key);
    }
  }

  private syncPiece(peg: Peg, piece: Piece, y: number, logic: LeineLogic, live: Set<number>): void {
    if (logic.has(peg, piece) || piece.at - logic.travelled > R.sightM) return;
    const key = piece.id * 10 + peg.slot;
    const node = this.pools?.[piece.kind].acquire(key);
    live.add(key);
    this.shown.set(key, piece.kind);
    const flutter = Math.sin(logic.clock.time * 11 + piece.id) * 0.1;
    node?.position.set(PEG_X + (piece.at - logic.travelled) * SCALE, y, 0);
    if (node) node.rotation.z = -0.22 * logic.wind + flutter * logic.wind;
  }

  private syncPeg(peg: Peg, y: number, now: number, dt: number): void {
    const node = this.pegs.get(peg.slot);
    const snap = peg.snapAt < 0 ? 0 : Math.max(0, 1 - (now - peg.snapAt) / 0.25);
    node?.position.set(PEG_X, y - snap * 0.16, -0.25);
    node?.scaling.set(1 - snap * 0.45, 1, 1);
    const figure = this.figures.get(peg.slot);
    figure?.place(PEG_X - 1.25, 0, Math.PI * 0.72, y - 1.55 + snap * 0.12);
    figure?.show({ stunned: now < peg.closedUntil, moving: false }, dt, this.over);
  }
}

export const waescheleine: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Waescheleine(),
};
