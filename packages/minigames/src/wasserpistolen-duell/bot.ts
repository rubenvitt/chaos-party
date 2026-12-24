/**
 * Bot für Wasserpistolen-Duell: fängt kurz nach dem letzten Wort an zu pumpen, liest jedes neue
 * Wort mit seiner Reaktionszeit und lässt bei „LOS“ los. Ungeduldige fallen auf Finten herein.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { DUELL_RULES as R, DuellLogic } from './logic.ts';

export class DuellBot extends KitBot<DuellLogic> {
  private judged = -1;
  private plannedFor = -1;
  private pumpAt = 0;
  private releaseAt = Infinity;

  act(game: DuellLogic): BotAction | null {
    const me = game.shooter(this.slot);
    const now = game.clock.time;
    if (!me || now < me.wetUntil) return null;
    const { profile, rng } = this;
    const { sign } = game;
    if (sign && sign.id > this.judged) {
      this.senses.see(sign.id, sign.at);
      if (this.senses.noticed(sign.id, now)) {
        this.judged = sign.id;
        const fooled = sign.real
          ? rng.next() >= profile.lapse
          : rng.next() < profile.falseStart * 0.8;
        // Lesen dauert länger als bloßes Sehen.
        if (fooled) this.releaseAt = now + (profile.reactionMs / 1000) * 0.3;
      }
    }
    if (me.pumpAt !== null && now >= this.releaseAt) {
      this.releaseAt = Infinity;
      this.decisions++;
      return { release: ['a'] };
    }
    if (me.pumpAt !== null || sign) return null;
    const next = game.signals.find((signal) => signal.at > now);
    if (next && next.id !== this.plannedFor) {
      this.plannedFor = next.id;
      // Zwischen Pause und Wort liegt im Mittel eine gute Sekunde: rechtzeitig voll sein.
      const spread = (1 - profile.judgement) * 0.9 + 0.1;
      this.pumpAt = now + Math.max(0, 0.15 + gaussian(rng) * spread);
      this.releaseAt = Infinity;
    }
    return now >= this.pumpAt ? { hold: ['a'] } : null;
  }
}

/** Wasserpistolen-Duell für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const DUELL_BOT_ADAPTER = kitBotAdapter(DuellLogic, DuellBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.pump(slot);
    if (action.press?.includes('a') || action.release?.includes('a')) game.release(slot);
  },
});

/** Störer: spritzt bei jedem Wort, ohne es zu lesen; pumpt erst, wenn das Wort schon steht. */
export const DUELL_INTRUDERS = [
  kitIntruder<DuellLogic>('blind', 'Spritzt bei jedem Wort', (game, slot, normal) => {
    const me = game.shooter(slot);
    const { sign } = game;
    if (me?.pumpAt == null) return normal.act(game);
    return sign && game.clock.time > sign.at + 0.3 ? { release: ['a'] } : null;
  }),
  kitIntruder<DuellLogic>('spaet', 'Pumpt erst bei „LOS“', (game, slot) => {
    const me = game.shooter(slot);
    const { sign } = game;
    if (!sign?.real) return null;
    const now = game.clock.time;
    if (me?.pumpAt == null) return now > sign.at + 0.3 ? { hold: ['a'] } : null;
    return now > sign.until + R.pauseS * 0.1 ? { release: ['a'] } : null;
  }),
];
