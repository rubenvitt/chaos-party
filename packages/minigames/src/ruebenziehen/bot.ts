/**
 * Bot für Rübenziehen: zieht im Wechsel, so schnell seine Hände es sauber schaffen, und hört auf,
 * wenn er die wackelnden Blätter bemerkt. Schwächere übersehen sie öfter oder greifen daneben.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RUEBEN_RULES as R, RuebenLogic, type Hand } from './logic.ts';

const other = (hand: Hand | null): Hand => (hand === 'a' ? 'b' : 'a');

export class RuebenBot extends KitBot<RuebenLogic> {
  private nextAt = 0.3;
  private pausedFor = -1;
  private warned = -1;
  private blind = false;

  act(game: RuebenLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.puller(this.slot);
    const now = game.clock.time;
    if (!me || now < me.downUntil) return null;
    const { tug } = me;
    if (game.mood(me) !== 'ruhig') {
      this.senses.see(tug.id, now);
      if (this.warned !== tug.id) {
        this.warned = tug.id;
        // Wackelnde Blätter übersieht man selten ganz.
        this.blind = rng.next() < (1 - profile.awareness) * 0.35;
      }
      if (!this.blind && this.senses.noticed(tug.id, now)) this.pausedFor = tug.id;
      // Wer die Blätter übersieht, merkt spätestens den Ruck selbst.
      if (now > tug.from + profile.reactionMs / 1000) this.pausedFor = tug.id;
    }
    if (this.pausedFor === tug.id) {
      this.nextAt = now + (profile.reactionMs * 0.4) / 1000;
      return null;
    }
    if (now < this.nextAt) return null;
    const drift = Math.abs(gaussian(rng)) * profile.timingSdMs * 0.4;
    this.nextAt = now + R.pullS + (drift + profile.reactionMs * 0.08) / 1000;
    this.decisions++;
    const hand = rng.next() < profile.lapse * 0.15 ? (me.hand ?? 'a') : other(me.hand);
    return { press: [hand] };
  }
}

/** Rübenziehen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const RUEBEN_BOT_ADAPTER = kitBotAdapter(RuebenLogic, RuebenBot, {
  apply: (game, slot, action) => {
    for (const hand of action.press ?? []) game.pull(slot, hand);
  },
});

/** Störer: hämmert im Wechsel und schaut nie auf die Blätter. */
export const RUEBEN_INTRUDERS = [
  kitIntruder<RuebenLogic>('haemmern', 'Hämmert abwechselnd', (game, slot) => {
    const me = game.puller(slot);
    if (!me || game.clock.time - me.pulledAt < 0.1) return null;
    return { press: [other(me.hand)] };
  }),
  kitIntruder<RuebenLogic>('stur', 'Zieht sauber, hört nie auf', (game, slot) => {
    const me = game.puller(slot);
    if (!me || game.clock.time - me.pulledAt < R.pullS) return null;
    return { press: [other(me.hand)] };
  }),
];
