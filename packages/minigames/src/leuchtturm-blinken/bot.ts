/**
 * Bot für Leuchtturm-Blinken: merkt sich die Zeichen, die er gesehen hat, sucht darin die kürzeste
 * Wiederholung und blinkt sie weiter. Was er vergessen hat, macht seine Regel wackelig.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { TURM_RULES as R, TurmLogic, type Sign } from './logic.ts';

export class TurmBot extends KitBot<TurmLogic> {
  private round = -1;
  private seen: (Sign | null)[] = [];
  private period = 2;
  private pressAt = 0;

  act(game: TurmLogic): BotAction | null {
    const { profile, rng } = this;
    const { phase, round } = game.rounds;
    const now = game.clock.time;
    const boat = game.boat(this.slot);
    if (phase !== 'fragen' || !boat || boat.answers.length >= R.answers) return null;
    if (this.round !== round) {
      this.round = round;
      this.think(game);
      this.pressAt = now + profile.reactionMs / 1000 + rng.next() * 0.3;
    }
    if (now < this.pressAt) return null;
    const beat = 0.24 + profile.reactionMs / 2500 + gaussian(rng) * 0.05;
    this.pressAt = now + Math.max(0.12, beat);
    this.decisions++;
    let sign = this.next(game.shown + boat.answers.length);
    if (!sign) {
      // Weiß er nicht weiter, hört er lieber auf; Neulinge raten trotzdem oft.
      if (rng.next() < profile.judgement) this.pressAt = Infinity;
      else sign = rng.next() < 0.5 ? 'kurz' : 'lang';
    }
    return sign ? { press: [sign === 'kurz' ? 'a' : 'b'] } : null;
  }

  private think(game: TurmLogic): void {
    const { profile, rng } = this;
    const { period } = R.rounds[game.rounds.round] ?? R.rounds[0];
    // Wiederholtes merkt man sich als Gruppe, dazu ein wenig für die Länge der Reihe.
    const chance = recallChance(profile, period + 2.5);
    this.seen = game.signs.slice(0, game.shown).map((sign, n) => {
      return game.fogged.has(n) || rng.next() > chance ? null : sign;
    });
    this.period = [2, 3, 4, 5].find((length) => this.fits(length)) ?? 2;
  }

  private fits(period: number): boolean {
    return this.seen.every((sign, n) => {
      const before = this.seen[n - period];
      return !sign || !before || sign === before;
    });
  }

  private next(index: number): Sign | null {
    for (let n = index - this.period; n >= 0; n -= this.period) {
      const sign = this.seen[n];
      if (sign) return sign;
    }
    return null;
  }
}

/** Leuchtturm-Blinken für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const TURM_BOT_ADAPTER = kitBotAdapter(TurmLogic, TurmBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.answer(slot, 'kurz');
    if (press?.includes('b')) game.answer(slot, 'lang');
  },
});

export const TURM_INTRUDERS = [
  kitIntruder<TurmLogic>('kurz', 'Blinkt immer nur kurz', () => ({ press: ['a'] })),
];
