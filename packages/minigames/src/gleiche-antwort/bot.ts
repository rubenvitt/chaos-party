/**
 * Bot für „Gleiche Antwort“. Bauchgefühl: der eigene Liebling oder irgendwas mit Herzen. Wer
 * nachdenkt, geht dorthin, wo er die meisten anderen vermutet.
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
import { ANSWERS, ANTWORT_RULES, AntwortLogic, type AnswerId, type AnswerPicks } from './logic.ts';

export class AntwortBot extends VoteBot<AntwortLogic> {
  protected override readonly dreams = 30;

  protected hunch(game: AntwortLogic, slot: Slot, rng: MinigameRng): AnswerId {
    const own = slot === this.slot ? game.favouriteOf(slot) : null;
    if (rng.next() < (this.attentive(slot) ? 0.3 : 0.8)) return own ?? rng.pick(ANSWERS);
    return drawWeighted(ANSWERS, (id) => (game.hearts[ANSWERS.indexOf(id)] ?? 0) ** 2, rng);
  }

  protected gain(game: AntwortLogic, slot: Slot, picks: Picks): number {
    const answers = picks as AnswerPicks;
    if (!game.crowd(answers).includes(slot)) return 0;
    // Den Liebling der anderen kennt niemand, den eigenen schon.
    const liked = slot === this.slot && answers.get(slot) === game.favouriteOf(slot);
    return game.size(answers.get(slot), answers) + (liked ? ANTWORT_RULES.favourite : 0);
  }
}

export const ANTWORT_BOT_ADAPTER = kitBotAdapter(AntwortLogic, AntwortBot, { apply: applyVote });

export const ANTWORT_INTRUDERS = [
  kitIntruder<AntwortLogic>('immer-eins', 'Nimmt immer die erste Antwort', (game, slot) =>
    game.asking && !game.hasChosen(slot) ? { stick: { x: -1, y: 0 }, press: ['a'] } : null,
  ),
];
