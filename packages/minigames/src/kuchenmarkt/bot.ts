/**
 * Bot für den Kuchenmarkt. Bauchgefühl: viele Gäste, hoher Preis; wenige Gäste, billig. Wer
 * nachdenkt, stellt sich die Schilder der anderen vor und bleibt knapp darunter.
 */
import {
  applyVote,
  kitBotAdapter,
  kitIntruder,
  VoteBot,
  type Picks,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { MARKT_RULES, MarktLogic, PRICES, type Price, type PriceTags } from './logic.ts';

export class MarktBot extends VoteBot<MarktLogic> {
  protected override readonly dreams = 24;

  protected hunch(game: MarktLogic, _slot: Slot, rng: MinigameRng): Price {
    const share = game.customers / (game.slots.length * MARKT_RULES.stock);
    const mood = share * 3.4 - 0.6 + (rng.next() - 0.5) * 3;
    return PRICES[Math.max(0, Math.min(3, Math.round(mood)))] ?? 'guenstig';
  }

  protected gain(game: MarktLogic, slot: Slot, picks: Picks): number {
    const tags = picks as PriceTags;
    const price = tags.get(slot);
    const sold = game.sell(tags).filter((seller) => seller === slot).length;
    return price ? sold * game.coins(price) : 0;
  }
}

export const MARKT_BOT_ADAPTER = kitBotAdapter(MarktLogic, MarktBot, { apply: applyVote });

export const MARKT_INTRUDERS = [
  kitIntruder<MarktLogic>('immer-billig', 'Ist immer der Billigste', (game, slot) =>
    game.asking && !game.hasChosen(slot) ? { stick: { x: -1, y: 0 }, press: ['a'] } : null,
  ),
];
