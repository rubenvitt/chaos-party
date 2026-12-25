/**
 * Bot für den Kuchen-Schnapper. Bauchgefühl: Je größer die Torte, desto eher schnappt man, mit Sahne
 * im Gesicht traut man sich seltener. Wer nachdenkt, zählt, wer gerade wohl zugreift.
 */
import {
  applyVote,
  kitBotAdapter,
  kitIntruder,
  VoteBot,
  type Picks,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { SchnapperLogic, type Manner, type Manners } from './logic.ts';

export class SchnapperBot extends VoteBot<SchnapperLogic> {
  protected override readonly dreams = 24;
  protected override readonly effort = 2;
  protected override readonly respect = 0.3;
  protected override readonly sharpness = 5;

  protected hunch(game: SchnapperLogic, slot: Slot, rng: MinigameRng): Manner {
    const share = game.pieces / game.slots.length;
    const greed = this.temperOf(game, slot) * (0.45 + share * 0.2);
    return rng.next() < greed / (this.attentive(slot) ? 1 + game.cream(slot) : 1)
      ? 'schnappen'
      : 'teilen';
  }

  protected gain(game: SchnapperLogic, slot: Slot, picks: Picks): number {
    return game.outcome(picks as Manners).points.get(slot) ?? 0;
  }
}

export const SCHNAPPER_BOT_ADAPTER = kitBotAdapter(SchnapperLogic, SchnapperBot, {
  apply: applyVote,
});

export const SCHNAPPER_INTRUDERS = [
  kitIntruder<SchnapperLogic>('immer-gierig', 'Schnappt jedes Mal', (game, slot) =>
    game.asking && !game.hasChosen(slot) ? { press: ['b'] } : null,
  ),
];
