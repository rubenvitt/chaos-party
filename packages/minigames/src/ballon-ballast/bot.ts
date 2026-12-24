/**
 * Bot für Ballon-Ballast: steigt bis zu seiner Wunschhöhe, landet, sobald die Wolke grollt oder genug
 * im Korb liegt, und lässt den Sack am liebsten fallen, wenn jemand darunter schwebt.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { BALLON_RULES as R, BallonLogic, type Balloon } from './logic.ts';

export class BallonBot extends KitBot<BallonLogic> {
  private plan: { bags: number; pot: number } | null = null;
  private waitSince = 0;

  act(game: BallonLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.balloon(this.slot);
    const now = game.clock.time;
    if (me?.state !== 'flug') {
      this.plan = null;
      return null;
    }
    if (!this.plan) {
      this.plan = this.wish(game);
      this.waitSince = now;
    }
    const { sack } = game;
    if (sack) this.senses.see(sack.at, now);
    if (!this.looks()) return null;
    const { plan } = this;
    const pot = game.bank.pot(this.slot);
    const down = me.h / R.sink;
    const grumble = sack !== null && this.senses.noticed(sack.at, now, true);
    const closing = game.clock.remainingS < down + 0.5 + profile.reactionMs / 1000;
    if (me.h > 1 && pot > 0 && ((grumble && me.h > 3.2) || pot >= plan.pot || closing)) {
      this.decisions++;
      return { press: ['b'] };
    }
    if (me.bags <= plan.bags || now < me.readyAt || grumble) return null;
    // Kurz auf ein Ziel warten lohnt sich, ewig nicht.
    const target = this.below(game, me);
    if (!target && now - this.waitSince < 0.5 && rng.next() < profile.awareness) return null;
    this.waitSince = now;
    this.decisions++;
    return { press: ['a'] };
  }

  private below(game: BallonLogic, me: Balloon): boolean {
    return game.balloons.some((other) => {
      return other !== me && other.h > 0.6 && other.h < me.h - 1 && Math.abs(other.x - me.x) < 0.8;
    });
  }

  private wish(game: BallonLogic): { bags: number; pot: number } {
    const { profile, rng } = this;
    const factor = game.clock.finale ? 2 : 1;
    if (rng.next() < profile.judgement) return { bags: 0, pot: (26 + rng.next() * 14) * factor };
    return { bags: Math.floor(rng.next() * 4), pot: (6 + rng.next() * 60) * factor };
  }
}

/** Ballon-Ballast für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BALLON_BOT_ADAPTER = kitBotAdapter(BallonLogic, BallonBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('b')) game.land(slot);
    if (press?.includes('a')) game.drop(slot);
  },
});

export const BALLON_INTRUDERS = [
  kitIntruder<BallonLogic>('tiefflieger', 'Bleibt tief und landet dauernd', (game, slot) => {
    return { press: [game.bank.pot(slot) >= 3 ? 'b' : 'a'] };
  }),
  kitIntruder<BallonLogic>('ikarus', 'Steigt ganz hoch und landet erst am Schluss', (game) => {
    return { press: [game.clock.remainingS < 3 ? 'b' : 'a'] };
  }),
];
