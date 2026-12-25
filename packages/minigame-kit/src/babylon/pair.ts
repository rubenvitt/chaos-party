/**
 * Ablauf-Rahmen für „Zwei gegen zwei“ (CHAOS-111): `KitMinigame`, das die Aufstellung des Servers
 * (`ctx.teams`) an die Logik gibt und das Ergebnis nach Seiten wertet. Ohne Aufstellung (Vorschau,
 * Vertragstests) gilt `defaultCrews`, und die Plätze gehen nach Punkten.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  TEAM_MARKS,
  teamPlacements,
  type MinigameInfo,
  type MinigameOutcome,
  type MinigamePlacement,
  type MinigameRng,
  type Slot,
} from '@chaos-party/minigame-sdk';
import type { MinigameContext } from '@chaos-party/minigame-sdk/babylon';
import type { KitBotClass } from '../bots.ts';
import type { Crews, PairRules, Side } from '../pair.ts';
import { SlotFigure, type FigureState, type SlotFigureOptions } from './figures.ts';
import { KitMinigame, type KitLogic } from './minigame.ts';
import type { PropPart } from './parts.ts';
import { buildProp, type PropOptions } from './props.ts';
import type { MinigameStage } from './stage.ts';

/** Logik der Spielform: wie `KitLogicClass`, dazu beide Seiten. */
export type PairLogicClass<L> = new (
  slots: readonly Slot[],
  rng: MinigameRng,
  timeLimitMs: number,
  crews?: Crews,
) => L;

export abstract class PairMinigame<L extends PairRules & KitLogic<E>, E> extends KitMinigame<L, E> {
  private readonly marks = new Map<Slot, TransformNode>();

  constructor(
    info: MinigameInfo,
    prefix: string,
    private readonly PairLogic: PairLogicClass<L>,
    Bot: KitBotClass<L>,
  ) {
    super(info, prefix, PairLogic, Bot);
  }

  /**
   * Figuren aller Personen mit dem Zeichen ihrer Seite am Boden, damit auch im Gewühl klar ist, wer
   * zusammengehört. Die Zeichen folgen in `pose`.
   */
  protected async addFigures(
    stage: MinigameStage,
    logic: L,
    { mark = 0.62, ...options }: SlotFigureOptions & { readonly mark?: number } = {},
  ): Promise<void> {
    for (const player of this.ctx?.players ?? []) {
      const { slot } = player;
      const side = logic.sideOf(slot);
      this.marks.set(slot, buildEmblem(stage, side, { scale: mark, key: `f${String(slot)}` }));
      this.figures.set(slot, await SlotFigure.create(stage, player, options));
    }
  }

  /** Figur und Zeichen aufstellen und animieren; am Ende schauen alle zur Kamera. */
  protected pose(
    slot: Slot,
    at: { readonly x: number; readonly z: number; readonly heading: number; readonly y?: number },
    state: FigureState,
    dt: number,
  ): void {
    const { heading, x, y = 0, z } = at;
    const figure = this.figures.get(slot);
    figure?.place(x, z, this.over ? Math.PI : heading, y);
    figure?.show(state, dt, this.over);
    this.marks.get(slot)?.position.set(x, 0.04, z);
  }

  protected override createLogic(ctx: MinigameContext): L {
    const slots = ctx.players.map((player) => player.slot);
    const [a, b] = ctx.teams?.teams ?? [];
    return new this.PairLogic(slots, ctx.rng, ctx.timeLimitMs, a && b ? [a, b] : undefined);
  }

  protected override placements(logic: L): MinigamePlacement[] {
    const teams = this.ctx?.teams;
    if (!teams) return super.placements(logic);
    return teamPlacements(teams, logic.winner, this.scores(logic), this.info.scoring);
  }

  protected override outcome(logic: L): MinigameOutcome | null {
    return this.ctx?.teams ? { kind: 'teams', winner: logic.winner } : null;
  }

  protected override banner(logic: L): string {
    return logic.sidesText;
  }
}

/** Farbe einer Seite; dazu gehört immer das Zeichen (`buildEmblem`). */
export const sideColor = (side: Side): string => TEAM_MARKS[side].color;

const PLATE = { finish: 'lack', detail: 28, emissive: 0.35 } as const;
/** Sonne mit Strahlen und Mondsichel, flach am Boden (Oberseite nach +y). */
const EMBLEMS: readonly [readonly PropPart[], readonly PropPart[]] = [
  [
    ['cyl', [2, 2, 0.04], '#fff6dc', [0, 0, 0], PLATE],
    ['cyl', [0.9, 0.9, 0.06], '#f2a33a', [0, 0.02, 0], PLATE],
    ...Array.from({ length: 8 }, (_, n): PropPart => {
      const angle = (n * Math.PI) / 4;
      const at = [Math.cos(angle) * 0.7, 0.02, Math.sin(angle) * 0.7];
      return ['box', [0.3, 0.06, 0.14], '#f2a33a', at, { ...PLATE, rot: [0, -angle] }];
    }),
  ],
  [
    ['cyl', [2, 2, 0.04], '#eaf0ff', [0, 0, 0], PLATE],
    ['cyl', [1.4, 1.4, 0.06], '#5b7bd5', [-0.05, 0.02, 0], PLATE],
    ['cyl', [1.15, 1.15, 0.08], '#eaf0ff', [0.25, 0.02, 0.1], PLATE],
  ],
];

/** Zeichen einer Seite (☀ oder ☾), damit Teams nie nur an der Farbe zu erkennen sind. */
export function buildEmblem(
  stage: MinigameStage,
  side: Side,
  options: PropOptions & { readonly tilt?: number; readonly key?: string | number } = {},
): TransformNode {
  const { tilt, key = side, ...rest } = options;
  const node = buildProp(stage, 'teamzeichen', EMBLEMS[side], key, { ...rest, compact: true });
  if (tilt !== undefined) node.rotation.x = tilt;
  return node;
}
