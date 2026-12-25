/**
 * Pfeilwirrwarr (MG-147) – Ansicht: ein rundes Floß, dahinter eine große Tafel mit dem Pfeil und den
 * kleinen Ablenkern. Rote Pfeile tragen zusätzlich zwei Querbalken. Kurz vor dem Ende des Fensters
 * steigen ringsum Wellen hoch, nur auf der trockenen Seite nicht.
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
import { PfeilBot } from './bot.ts';
import { PFEILWIRRWARR_INFO as INFO } from './info.ts';
import { PfeilLogic, WAYS, type PfeilEvent, type Sailor } from './logic.ts';

const RAFT = arenaLayout({ form: 'rund', radius: 4.3 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const BOARD = { x: 0, y: 6, z: 6.2 } as const;
const WATER = '#4dabf7';

/** Pfeil nach oben, 2 m groß, Mitte im Ursprung. */
const arrow = (color: string, bars: boolean): PropPart[] => [
  ['box', [0.72, 1.35, 0.2], '#2b2426', [0, -0.42, 0.06], LACK],
  [
    'cyl',
    [0, 1.85, 1.15],
    '#2b2426',
    [0, 0.66, 0.06],
    { finish: 'lack', detail: 3, rot: [0, 0.52, 0], scale: [1, 1, 0.16] },
  ],
  ['box', [0.5, 1.3, 0.2], color, [0, -0.38, -0.08], { ...LACK, emissive: 0.45 }],
  [
    'cyl',
    [0, 1.5, 0.92],
    color,
    [0, 0.64, -0.08],
    { finish: 'lack', detail: 3, emissive: 0.45, rot: [0, 0.52, 0], scale: [1, 1, 0.16] },
  ],
  ...(bars ? [-0.28, -0.72] : []).map((y): PropPart => {
    return ['box', [1.15, 0.2, 0.2], '#ffffff', [0, y, -0.2], { ...LACK, emissive: 0.4 }];
  }),
];
const SMALL: readonly PropPart[] = [
  ['box', [0.34, 0.8, 0.14], '#868e96', [0, -0.25, 0], LACK],
  [
    'cyl',
    [0, 1, 0.66],
    '#868e96',
    [0, 0.42, 0],
    { finish: 'lack', detail: 3, rot: [0, 0.52, 0], scale: [1, 1, 0.16] },
  ],
];
const PANEL: readonly PropPart[] = [
  ['box', [9.6, 4.2, 0.24], '#6b4428', [0, 0, 0.42], MATT],
  ['box', [9.1, 3.7, 0.12], '#fff3d6', [0, 0, 0.28], MATT],
  ['box', [0.4, 6, 0.3], '#6b4428', [-4.2, -3.4, 0.5], MATT],
  ['box', [0.4, 6, 0.3], '#6b4428', [4.2, -3.4, 0.5], MATT],
];
const TIMER: readonly PropPart[] = [
  ['box', [9.1, 0.22, 0.2], '#ff7a00', [0, 0, 0], { ...LACK, emissive: 0.4 }],
];
const PAD: readonly PropPart[] = [
  ['cyl', [2.7, 2.8, 0.08], '#ffe8a3', [0, 0.05, 0], { ...MATT, detail: 24 }],
];
/** Welle, die auf eine Seite klatscht: drei Buckel und Schaum. */
const WAVE: readonly PropPart[] = [
  ...[-1.5, 0, 1.5].map((x): PropPart => {
    return ['ball', [2, 1.5, 1.2], WATER, [x, 0.1, 0], { ...LACK, alpha: 0.85 }];
  }),
  ...[-1.1, 0.1, 1.2].map((x): PropPart => [
    'ball',
    [0.8, 0.4, 0.6],
    '#ffffff',
    [x, 0.85, -0.1],
    MATT,
  ]),
];
/** Kleine Pfeile links und rechts vom großen. */
const DECOYS = [-1, 1].flatMap((side) => {
  return [1.05, 0, -1.05].map((y, n) => ({ x: side * (n === 1 ? 3.6 : 2.5), y }));
});

class Pfeilwirrwarr extends KitMinigame<PfeilLogic, PfeilEvent> {
  private readonly arrows: TransformNode[] = [];
  private readonly decoys: TransformNode[] = [];
  private readonly waves: TransformNode[] = [];
  private timer: TransformNode | null = null;
  private readonly spots = new Map<Slot, { x: number; z: number }>();

  constructor() {
    super(INFO, 'pfeil', PfeilLogic, PfeilBot);
  }

  protected async build(stage: MinigameStage, _logic: PfeilLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', RAFT, {
      position: { x: 0, y: 8.6, z: -15.5 },
      target: { x: 0, y: 3.1, z: 0.6 },
    });
    await buildArena(stage, RAFT, { ort: 'teich', kulisse: true });
    buildProp(stage, 'tafel', PANEL, 0, BOARD);
    this.timer = buildProp(stage, 'zeitbalken', TIMER, 0, { ...BOARD, y: BOARD.y - 2.4 });
    for (const [n, parts] of [arrow('#1c7ed6', false), arrow('#e03131', true)].entries()) {
      this.arrows.push(buildProp(stage, 'pfeil', parts, n, { ...BOARD, scale: 1.3, hidden: true }));
    }
    for (const [n, { x, y }] of DECOYS.entries()) {
      const at = { x: BOARD.x + x, y: BOARD.y + y, z: BOARD.z, scale: 0.85, hidden: true };
      this.decoys.push(buildProp(stage, 'kleiner-pfeil', SMALL, n, at));
    }
    for (const [n, { x, z }] of WAYS.entries()) {
      await stage.pace();
      buildProp(stage, 'feld', PAD, n, { x: x * 2.75, z: z * 2.75 });
      this.waves.push(buildProp(stage, 'welle', WAVE, n, { turn: Math.atan2(x, z), hidden: true }));
    }
    for (const player of ctx.players) {
      await stage.pace();
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PfeilLogic): PfeilEvent | null {
    return input.type === 'move' ? logic.point(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: PfeilLogic) {
    const sailor = logic.sailor(slot);
    if (sailor?.dry === false) return 'pitschnass';
    return sailor && sailor.streak >= 3 ? `${String(sailor.streak)}× trocken` : undefined;
  }

  protected override banner({ factor, phase, red }: PfeilLogic) {
    if (phase !== 'pfeil') return undefined;
    if (red) return 'Rot! Andersherum!';
    return factor > 1 ? 'Jetzt zählt es doppelt!' : undefined;
  }

  protected onEvent(event: PfeilEvent, fx: Sdk.MinigameFx, logic: PfeilLogic): void {
    switch (event.type) {
      case 'arrow':
        fx.sound(logic.red ? 'buzz' : 'pop', { volume: 0.4, pitch: logic.red ? 0.8 : 1.1 });
        return;
      case 'hop':
        fx.sound('tick', { volume: 0.2, pitch: 1.2 });
        return;
      case 'splash':
        fx.sound('splash', { volume: 0.6 });
        for (const [n, { x, z }] of WAYS.entries()) {
          if (n !== logic.safe) fx.burst('splash', { x: x * 3, y: 0.8, z: z * 3 }, WATER);
        }
        return;
      case 'dry': {
        const at = this.spots.get(event.slot);
        if (at) fx.burst('sparkle', { x: at.x, y: 1.6, z: at.z });
        return;
      }
      case 'wet':
        fx.sound('fall', { volume: 0.25, pitch: 1.3 });
    }
  }

  protected sync(dt: number, logic: PfeilLogic): void {
    const showing = logic.wave >= 0 && !this.over;
    const { phase, share } = logic;
    for (const [n, node] of this.arrows.entries()) {
      node.setEnabled(showing && n === (logic.red ? 1 : 0));
      node.rotation.z = (-logic.arrow * Math.PI) / 2;
      node.scaling.setAll(1.3 * (phase === 'pfeil' ? 0.6 + Math.min(1, share * 6) * 0.4 : 1));
    }
    for (const [n, node] of this.decoys.entries()) {
      const way = logic.decoys[n];
      node.setEnabled(showing && way !== undefined);
      node.rotation.z = (-(way ?? 0) * Math.PI) / 2;
    }
    this.timer?.setEnabled(showing && phase === 'pfeil');
    if (this.timer) this.timer.scaling.x = Math.max(0.01, 1 - share);
    for (const [n, node] of this.waves.entries()) {
      const way = WAYS[n] ?? WAYS[0];
      // Erst beim Klatschen verrät sich, welche Seite trocken bleibt.
      const crash = phase === 'pause' && logic.wave >= 0 && n !== logic.safe;
      const swell =
        phase === 'pfeil' ? share * 0.35 : crash ? Math.sin(Math.min(1, share) * Math.PI) : 0;
      node.setEnabled(swell > 0.02);
      const reach = crash ? 5.4 - swell * 2 : 5.6;
      node.position.set(way.x * reach, -0.9 + swell * 1.5, way.z * reach);
    }
    for (const [index, sailor] of logic.sailors.entries()) this.place(sailor, index, logic, dt);
  }

  private place(sailor: Sailor, index: number, logic: PfeilLogic, dt: number): void {
    const { dry, side, slot } = sailor;
    const spread = (index - (logic.sailors.length - 1) / 2) * 0.72;
    const way = side === null ? null : WAYS[side];
    // Nebeneinander quer zur Blickrichtung, in der Mitte in einer Reihe.
    const to = way
      ? {
          x: way.x * 2.75 + (way.z === 0 ? spread * 0.35 : spread),
          z: way.z * 2.75 + (way.z === 0 ? spread : 0),
        }
      : { x: spread * 1.2, z: 0 };
    const at = this.spots.get(slot) ?? { ...to };
    this.spots.set(slot, at);
    const gap = Math.hypot(to.x - at.x, to.z - at.z);
    const step = gap > 0 ? Math.min(1, (dt * 17) / gap) : 0;
    at.x += (to.x - at.x) * step;
    at.z += (to.z - at.z) * step;
    const jumping = gap > 0.3;
    const figure = this.figures.get(slot);
    const back = logic.phase === 'pfeil' ? 0 : Math.PI;
    figure?.place(
      at.x,
      at.z,
      jumping ? Math.atan2(to.x - at.x, to.z - at.z) : back,
      jumping ? 0.45 : 0,
    );
    figure?.show({ stunned: dry === false, dashing: jumping, moving: false }, dt, this.over);
  }
}

export const pfeilwirrwarr: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Pfeilwirrwarr(),
};
