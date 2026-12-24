/**
 * Bot für Kaktus-Darts: bewertet die freien Felder (was bringt ein Stachel für die Mehrheit?) und
 * wirft, wenn ein gutes vor ihm vorbeikommt. Mit weniger Überblick nimmt er das nächstbeste.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { FIELDS, KAKTUS_RULES as R, KaktusLogic, type Darter } from './logic.ts';

export class KaktusBot extends KitBot<KaktusLogic> {
  private throwAt = Infinity;
  private aimedRound = 0;

  act(game: KaktusLogic): BotAction | null {
    const me = game.darter(this.slot);
    const now = game.clock.time;
    if (!me || game.phase !== 'werfen') return null;
    if (this.aimedRound !== game.round) {
      this.aimedRound = game.round;
      this.throwAt = Infinity;
    }
    if (now < me.readyAt || me.spikes === 0) return null;
    if (this.throwAt === Infinity) {
      if (!this.looks()) return null;
      this.plan(game, me, now);
      return null;
    }
    if (now < this.throwAt) return null;
    this.throwAt = Infinity;
    // Letzter Blick: Ist da inzwischen einer? Wer aufpasst, wartet lieber.
    const taken = game.owners[game.fieldAt(me.side, R.flightS)] !== null;
    if (taken && this.rng.next() < this.profile.awareness) return null;
    this.decisions++;
    return { press: ['a'] };
  }

  /** Sucht in den nächsten Sekunden den Moment mit dem besten Feld. */
  private plan(game: KaktusLogic, me: Darter, now: number): void {
    const { profile, rng } = this;
    const seconds = Math.min(2.6, game.phaseEndsAt - now - R.flightS);
    const width = (Math.PI * 2) / FIELDS / Math.abs(game.spin);
    const moments: { at: number; worth: number }[] = [];
    for (let at = profile.reactionMs / 1000; at < seconds; at += width / 6) {
      const field = game.fieldAt(me.side, at + R.flightS);
      // Nur die Mitte eines Felds anpeilen.
      const middle =
        game.fieldAt(me.side, at + R.flightS - width / 4) === field &&
        game.fieldAt(me.side, at + R.flightS + width / 4) === field;
      if (!middle || game.owners[field] !== null) continue;
      moments.push({ at, worth: this.worth(game, me, field) / (at + 1.4) });
    }
    if (moments.length === 0) return;
    const best = moments.sort((a, b) => b.worth - a.worth)[0];
    const pick = rng.next() < profile.judgement ? best : rng.pick(moments);
    const slip = (gaussian(rng) * profile.timingSdMs) / 1000;
    this.throwAt = now + (pick?.at ?? 0) + slip;
  }

  private worth(game: KaktusLogic, me: Darter, field: number): number {
    const zone = game.zoneOf(field);
    const value = game.values[zone] ?? 1;
    const mine = game.held(this.slot, zone);
    const others = game.slots.filter((slot) => slot !== this.slot);
    const rival = Math.max(...others.map((slot) => game.held(slot, zone)));
    if (mine >= R.majority || rival >= R.majority) return 0.05;
    // Zweites Feld macht die Farbe voll, beim Gegner verhindert es genau das.
    if (mine === 1) return value * 2.4;
    if (rival === 1) return value * 0.7;
    return me.spikes > 1 ? value : 0.3;
  }
}

/** Kaktus-Darts für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KAKTUS_BOT_ADAPTER = kitBotAdapter(KaktusLogic, KaktusBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.throwSpike(slot);
  },
});

export const KAKTUS_INTRUDERS = [
  kitIntruder<KaktusLogic>('schnell', 'Wirft auf jedes freie Feld', (game, slot) => {
    const me = game.darter(slot);
    const free = me && game.owners[game.fieldAt(me.side, R.flightS)] === null;
    return free ? { press: ['a'] } : null;
  }),
  kitIntruder<KaktusLogic>('teuer', 'Wirft nur auf die teuerste Farbe', (game, slot) => {
    const me = game.darter(slot);
    if (!me) return null;
    const field = game.fieldAt(me.side, R.flightS);
    const top = game.values[game.zoneOf(field)] === Math.max(...game.values);
    return top && game.owners[field] === null ? { press: ['a'] } : null;
  }),
];
