/**
 * Bot für Nussknacker: rechnet mit dem Etikett, wie gefährlich der nächste Biss ist, und sichert,
 * sobald mehr zu verlieren als zu gewinnen ist. Ungeübte hören nach Gefühl auf.
 */
import { KitBot, kitBotAdapter, kitIntruder, type BotAction } from '@chaos-party/minigame-kit';
import { NUSS_RULES as R, NussLogic, type Bowl } from './logic.ts';

export class NussBot extends KitBot<NussLogic> {
  private serial = -1;
  private pressAt = 0;
  /** Nach Gefühl: so viele Nüsse je Schale; `null` = er rechnet. */
  private gut: number | null = null;

  act(game: NussLogic): BotAction | null {
    const { profile, rng } = this;
    const bowl = game.bowl(this.slot);
    const now = game.clock.time;
    if (!bowl || now < bowl.readyAt) {
      this.pressAt = now + (profile.reactionMs / 1000) * (0.4 + rng.next() * 0.6);
      return null;
    }
    if (this.serial !== bowl.serial) {
      this.serial = bowl.serial;
      this.gut = rng.next() < profile.judgement ? null : rng.int(2, 8);
    }
    if (now < this.pressAt) return null;
    this.decisions++;
    const pot = game.bank.pot(this.slot);
    const last = game.clock.remainingS < R.crackS + 0.35 + profile.reactionMs / 1000;
    const stop = this.gut === null ? this.sated(game, bowl, pot) : bowl.nuts >= this.gut;
    return { press: [pot > 0 && (stop || last || bowl.rest.length === 0) ? 'b' : 'a'] };
  }

  private sated(game: NussLogic, bowl: Bowl, pot: number): boolean {
    const danger = game.danger(bowl);
    if (!bowl.loose) return false;
    // Ein verlorener Topf kostet auch die Zeit, in der der Zahn wehtut.
    return danger * (pot + 6) > (1 - danger) * game.worth(bowl) * 1.25;
  }
}

/** Nussknacker für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KNACKER_BOT_ADAPTER = kitBotAdapter(NussLogic, NussBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('b')) game.secure(slot);
    else if (press?.includes('a')) game.crack(slot);
  },
});

export const KNACKER_INTRUDERS = [
  kitIntruder<NussLogic>('einzeln', 'Sichert nach jeder Nuss', (game, slot) => {
    return { press: [game.bank.pot(slot) > 0 ? 'b' : 'a'] };
  }),
  kitIntruder<NussLogic>('nimmersatt', 'Sichert nie vor dem Ende', (game) => {
    return { press: [game.clock.remainingS < 0.5 ? 'b' : 'a'] };
  }),
  kitIntruder<NussLogic>('drei', 'Sichert immer nach drei Nüssen', (game, slot) => {
    return { press: [(game.bowl(slot)?.nuts ?? 0) >= 3 ? 'b' : 'a'] };
  }),
];
