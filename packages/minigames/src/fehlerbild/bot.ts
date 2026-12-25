/**
 * Bot für Fehlerbild: schaut sich jedes Ding eine Weile in beiden Bildern an. Manchen Unterschied
 * übersieht er, manchen bildet er sich ein. In der zweiten Runde über das Bild schaut er genauer.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { BildLogic } from './logic.ts';

export class BildBot extends KitBot<BildLogic> {
  private round = -1;
  private at = -1;
  private readyAt = 0;
  private looked = 0;

  act(game: BildLogic): BotAction | null {
    const me = game.seeker(this.slot);
    if (!me || game.rounds.phase !== 'fragen' || me.stamps === 0) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.at = -1;
      this.looked = 0;
    }
    if (this.at !== me.at) {
      this.at = me.at;
      this.looked++;
      this.readyAt = now + 0.14 + (profile.reactionMs / 1000) * (0.8 + rng.next() * 0.6);
    }
    if (now < this.readyAt) return null;
    this.at = -1;
    this.decisions++;
    const again = this.looked > game.items.length ? 0.15 : 0;
    const sees = game.items[me.at]?.change
      ? 0.5 + profile.awareness * 0.22 + again
      : 0.02 + (1 - profile.judgement) * 0.1;
    return { press: [rng.next() < sees ? 'b' : 'a'] };
  }
}

/** Fehlerbild für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BILD_BOT_ADAPTER = kitBotAdapter(BildLogic, BildBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.next(slot);
    if (press?.includes('b')) game.stamp(slot);
  },
});

export const BILD_INTRUDERS = [
  kitIntruder<BildLogic>('stempler', 'Stempelt alles, was unter die Lupe kommt', () => {
    return { press: ['b'] };
  }),
];
