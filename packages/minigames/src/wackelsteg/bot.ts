/**
 * Bot für Wackelsteg: legt nach, wenn der nächste Kürbis den Steg nicht zu tief drückt, wartet das
 * Wippen ab und hört auf, sobald es knapp wird oder die Ente ihn anpeilt.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { STEG_RULES as R, StegLogic } from './logic.ts';

export class StegBot extends KitBot<StegLogic> {
  /** Sicherheitsabstand für den nächsten Kürbis. */
  private margin: number | null = null;
  private nextAt = 0;

  act(game: StegLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.jetty(this.slot);
    const now = game.clock.time;
    if (!me || me.brokenUntil > 0 || now < me.readyAt || now < this.nextAt) return null;
    if (!this.looks()) return null;
    if (this.margin === null || me.pumpkins === 0) {
      const base = rng.next() < profile.judgement ? 0.1 : rng.next() * 0.55 - 0.15;
      this.margin = base + Math.abs(gaussian(rng)) * profile.timingSdMs * 0.0006;
    }
    const { duck } = game;
    if (duck && !duck.landed) this.senses.see(duck.landsAt, now);
    const target = duck?.to === this.slot && !duck.landed;
    const ducky = target && this.senses.noticed(duck.landsAt, now, true);
    // Kommt die Ente, zählt ihr Gewicht schon mit.
    const extra = ducky && me.pumpkins > 2 ? 0.22 : 0;
    const left = game.clock.remainingS;
    if (left < 0.6 && me.pumpkins > 0) return null;
    if (game.deepest(me, 1) + extra > R.limit - this.margin) return null;
    this.decisions++;
    this.nextAt = now + 0.05 + rng.next() * (profile.reactionMs / 1500);
    return { press: ['a'] };
  }
}

/** Wackelsteg für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const STEG_BOT_ADAPTER = kitBotAdapter(StegLogic, StegBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.add(slot);
  },
});

/** Legt stur `n` Kürbisse im schnellsten Takt und wartet dann auf die Ernte. */
const steady = (id: string, label: string, n: number) =>
  kitIntruder<StegLogic>(id, label, (game, slot) => {
    const jetty = game.jetty(slot);
    return jetty && jetty.pumpkins < n ? { press: ['a'] } : null;
  });

export const STEG_INTRUDERS = [
  steady('zwei', 'Erntet immer nur zwei Kürbisse', 2),
  steady('fuenf', 'Legt blind fünf Kürbisse', 5),
];
