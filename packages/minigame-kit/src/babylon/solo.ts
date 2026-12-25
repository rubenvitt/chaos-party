/**
 * Ablauf-Rahmen für „Einer gegen alle“ (CHAOS-110): `KitMinigame`, das die Rolle aus der
 * Aufstellung des Servers (`ctx.teams`) an die Logik gibt und das Ergebnis nach Seiten wertet.
 * Ohne Aufstellung (lokale Vorschau, Vertragstests) ist der erste Platz allein und die Plätze
 * gehen nach Punkten.
 */
import {
  teamPlacements,
  type MinigameInfo,
  type MinigameOutcome,
  type MinigamePlacement,
  type MinigameRng,
  type Slot,
} from '@chaos-party/minigame-sdk';
import type { MinigameContext } from '@chaos-party/minigame-sdk/babylon';
import type { KitBotClass } from '../bots.ts';
import { sidesBanner, type SoloRules } from '../solo.ts';
import { KitMinigame, type KitLogic } from './minigame.ts';

/** Logik der Spielform: wie `KitLogicClass`, dazu der Platz der Einzelnen. */
export type SoloLogicClass<L> = new (
  slots: readonly Slot[],
  rng: MinigameRng,
  timeLimitMs: number,
  solo?: Slot,
) => L;

export abstract class SoloMinigame<L extends SoloRules & KitLogic<E>, E> extends KitMinigame<L, E> {
  constructor(
    info: MinigameInfo,
    prefix: string,
    private readonly SoloLogic: SoloLogicClass<L>,
    Bot: KitBotClass<L>,
  ) {
    super(info, prefix, SoloLogic, Bot);
  }

  protected override createLogic(ctx: MinigameContext): L {
    const slots = ctx.players.map((player) => player.slot);
    return new this.SoloLogic(slots, ctx.rng, ctx.timeLimitMs, ctx.teams?.teams[0]?.[0]);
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
    return sidesBanner(logic.sides);
  }
}
