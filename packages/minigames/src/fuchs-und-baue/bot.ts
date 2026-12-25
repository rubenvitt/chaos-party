/**
 * Bot für Fuchs und Baue. Bauchgefühl: dorthin, wo viele Möhren liegen, und den Fuchs genau dorthin
 * schicken. Wer nachdenkt, meidet den Bau, auf den alle zeigen, und lockt den Fuchs von sich weg.
 */
import {
  applyVote,
  drawWeighted,
  kitBotAdapter,
  kitIntruder,
  VoteBot,
  type Picks,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { DENS, FuchsLogic, type Den, type DenPicks } from './logic.ts';

export class FuchsBot extends VoteBot<FuchsLogic> {
  protected override readonly dreams = 16;
  /** Was die anderen im anderen Abschnitt tun; gilt für eine ganze Vorstellung. */
  private rest: { of: Picks; picks: ReadonlyMap<Slot, Den | null> } | null = null;

  protected hunch(game: FuchsLogic, slot: Slot, rng: MinigameRng): Den {
    const own = slot === this.slot && game.phase === 'petzen' ? game.hideOf(slot) : null;
    return this.tempting(game, rng, own);
  }

  private tempting(game: FuchsLogic, rng: MinigameRng, own: Den | null = null): Den {
    return drawWeighted(DENS, (den) => (den === own ? 0 : game.worth(den) ** 2), rng);
  }

  protected gain(game: FuchsLogic, slot: Slot, picks: Picks): number {
    if (this.rest?.of !== picks) {
      const own = game.phase === 'petzen' ? game.hideOf(slot) : null;
      const guess = (s: Slot) => (s === slot ? own : this.tempting(game, this.rng));
      this.rest = { of: picks, picks: new Map(game.slots.map((s) => [s, guess(s)])) };
    }
    const others = this.rest.picks;
    const choices = picks as DenPicks;
    const [hides, tips] = game.phase === 'verstecken' ? [choices, others] : [others, choices];
    return game.outcome(hides, tips).points.get(slot) ?? 0;
  }
}

export const FUCHS_BOT_ADAPTER = kitBotAdapter(FuchsLogic, FuchsBot, { apply: applyVote });

/** Läuft immer in denselben Bau und zeigt auch noch darauf. */
export const FUCHS_INTRUDERS = [
  kitIntruder<FuchsLogic>('immer-links', 'Wählt immer den linken Bau', (game, slot) =>
    game.asking && !game.hasChosen(slot) ? { stick: { x: -1, y: 0 }, press: ['a'] } : null,
  ),
];
