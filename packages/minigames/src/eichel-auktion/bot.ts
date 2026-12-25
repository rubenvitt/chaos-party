/**
 * Bot für die Eichel-Auktion. Bauchgefühl: großer Schatz, großes Gebot. Wer nachdenkt, rechnet mit,
 * was jede Eichel in den restlichen Runden noch wert ist, und schaut in die Vorräte der anderen.
 */
import {
  applyVote,
  kitBotAdapter,
  kitIntruder,
  VoteBot,
  type Picks,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { AuktionLogic, type Bid, type Offers } from './logic.ts';

export class AuktionBot extends VoteBot<AuktionLogic> {
  protected override readonly dreams = 20;
  protected override readonly effort = 2;
  protected override readonly respect = 0.3;
  protected override readonly sharpness = 5;

  protected hunch(game: AuktionLogic, slot: Slot, rng: MinigameRng): string {
    const bids = game.bids(slot);
    const mood =
      game.prize / 4 +
      game.purse(slot) / 14 +
      rng.next() * (this.attentive(slot) ? 1 : 3) +
      this.temperOf(game, slot) * 2.4 -
      2.2;
    return bids[Math.max(0, Math.min(bids.length - 1, Math.round(mood)))] ?? 'nichts';
  }

  protected gain(game: AuktionLogic, slot: Slot, picks: Picks): number {
    const offers = picks as Offers;
    const won = game.highest(offers).slot === slot ? game.prize : 0;
    // Nach der letzten Runde ist eine Eichel nichts mehr wert.
    const roundsLeft = game.script.rounds - game.round - 1;
    const worth = 0.6 * Math.min(1, (roundsLeft * 2.5) / Math.max(1, game.purse(slot)));
    return won - game.price(slot, (offers.get(slot) as Bid | null) ?? null) * worth;
  }
}

export const AUKTION_BOT_ADAPTER = kitBotAdapter(AuktionLogic, AuktionBot, { apply: applyVote });

/** Bietet immer das Höchste, solange der Vorrat reicht. */
export const AUKTION_INTRUDERS = [
  kitIntruder<AuktionLogic>('alles-sofort', 'Bietet immer alles', (game, slot) => {
    const best = game.menu(slot).length - 1;
    const stick = [
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 0 },
      { x: 0, y: -1 },
    ][best];
    return game.asking && stick && !game.hasChosen(slot) ? { stick, press: ['a'] } : null;
  }),
];
