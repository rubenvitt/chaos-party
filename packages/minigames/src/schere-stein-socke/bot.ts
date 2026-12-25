/**
 * Bot für Schere, Stein, Socke. Bauchgefühl: gern das Zeichen des Tages, manchmal die Socke, nie
 * zweimal dasselbe. Wer nachdenkt, wirft, was gegen dieses Bauchgefühl am meisten bringt.
 */
import {
  applyVote,
  kitBotAdapter,
  kitIntruder,
  VoteBot,
  type Picks,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { SockeLogic, type Throws } from './logic.ts';

export class SockeBot extends VoteBot<SockeLogic> {
  protected hunch(game: SockeLogic, slot: Slot, rng: MinigameRng): string {
    const signs = game.menu(slot).map(({ id }) => id);
    if (rng.next() < 0.5) return game.star;
    return rng.pick(signs);
  }

  protected gain(game: SockeLogic, slot: Slot, picks: Picks): number {
    const { out, points } = game.outcome(picks as Throws);
    // Rausfliegen kostet die Aussicht auf die Krone.
    return (points.get(slot) ?? 0) - (out.includes(slot) ? 2 : 0);
  }
}

export const SOCKE_BOT_ADAPTER = kitBotAdapter(SockeLogic, SockeBot, { apply: applyVote });

/** Wirft immer dasselbe. */
export const SOCKE_INTRUDERS = [
  kitIntruder<SockeLogic>('nur-stein', 'Wirft immer Stein', (game, slot) =>
    game.asking && !game.hasChosen(slot) ? { stick: { x: 0, y: 1 }, press: ['a'] } : null,
  ),
];
