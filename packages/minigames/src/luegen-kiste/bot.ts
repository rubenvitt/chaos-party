/**
 * Bot für die Lügen-Kiste. Bauchgefühl: meist ehrlich, und wem es klimpert, dem glaubt man. Wer
 * nachdenkt, lügt nur, wenn das Klimpern die Lüge deckt, und rechnet aus, wie wahrscheinlich Gold ist.
 */
import {
  applyVote,
  kitBotAdapter,
  kitIntruder,
  VoteBot,
  type Picks,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { claimPoints, KISTE_RULES, KisteLogic, type Claim, type Verdict } from './logic.ts';

/** So oft behauptet jemand aus dem Bauch heraus Gold, obwohl Plunder darin liegt. */
const FIB = 0.4;

export class KisteBot extends VoteBot<KisteLogic> {
  protected override readonly dreams = 30;
  protected override readonly respect = 0;

  /** Eigener Inhalt bekannt, fremder aus dem Klimpern geraten. */
  private guess(game: KisteLogic, slot: Slot): Claim {
    if (slot === this.slot) return game.contentOf(slot);
    const { gold, plunder } = KISTE_RULES.rattle;
    const loud = game.rattles.has(slot);
    const [g, p] = loud ? [gold, plunder] : [1 - gold, 1 - plunder];
    return this.rng.next() < g / (g + p) ? 'gold' : 'plunder';
  }

  protected hunch(game: KisteLogic, slot: Slot, rng: MinigameRng): Claim | Verdict {
    if (game.phase === 'behaupten') {
      if (this.guess(game, slot) === 'gold') return rng.next() < 0.9 ? 'gold' : 'plunder';
      return rng.next() < FIB ? 'gold' : 'plunder';
    }
    return this.trusts(game, game.suspect(slot), rng) ? 'glauben' : 'zweifeln';
  }

  /** Glaubt man dem Klimpern und der Nase? */
  private trusts(game: KisteLogic, suspect: Slot, rng: MinigameRng): boolean {
    if (game.claims.get(suspect) === 'plunder') return rng.next() < 0.75;
    return rng.next() < (game.rattles.has(suspect) ? 0.8 : 0.35) - game.nose(suspect) * 0.08;
  }

  protected gain(game: KisteLogic, slot: Slot, picks: Picks): number {
    const { rng } = this;
    if (game.phase === 'behaupten') {
      const claim = picks.get(slot) as Claim;
      const trusted = rng.next() < (game.rattles.has(slot) ? 0.8 : 0.35) - game.nose(slot) * 0.08;
      return claimPoints(claim, this.guess(game, slot), !trusted);
    }
    // Was liegt wohl darin, wenn jemand das behauptet? Nur passende Vorstellungen zählen.
    const suspect = game.suspect(slot);
    const claim = game.claims.get(suspect) ?? null;
    const truth = this.guess(game, suspect);
    const fits = truth === 'gold' ? 0.9 : FIB;
    const weight = claim === 'gold' ? fits : 1 - fits;
    const lie = claim !== truth;
    return (picks.get(slot) === 'zweifeln') === lie ? weight : 0;
  }
}

export const KISTE_BOT_ADAPTER = kitBotAdapter(KisteLogic, KisteBot, { apply: applyVote });

export const KISTE_INTRUDERS = [
  kitIntruder<KisteLogic>('nur-zweifel', 'Sagt Plunder und zweifelt immer', (game, slot) =>
    game.asking && !game.hasChosen(slot) ? { press: ['b'] } : null,
  ),
];
