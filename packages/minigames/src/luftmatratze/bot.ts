/**
 * Bot für Luftmatratze: pumpt in seinem Rhythmus, bis er ein Leck bemerkt, und hält es dann zu.
 * Schwächere merken das Pfeifen spät und lassen manchmal zu früh los.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { MATRATZE_RULES as R, MatratzeLogic } from './logic.ts';

export class MatratzeBot extends KitBot<MatratzeLogic> {
  private nextAt = 0.2;
  private letGoAt = -1;
  private holding = false;

  act(game: MatratzeLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.mattress(this.slot);
    const now = game.clock.time;
    if (!me) return null;
    if (this.holding) {
      if (me.leak && now < this.letGoAt) return null;
      this.holding = false;
      // Bis die Hand wieder an der Pumpe ist, vergeht ein Moment.
      this.nextAt = now + profile.reactionMs / 2500;
      return { release: ['b'] };
    }
    if (me.leak && now >= this.nextAt) {
      this.senses.see(me.leak.id, now);
      if (this.senses.noticed(me.leak.id, now)) {
        const slip = rng.next() < profile.lapse * 2;
        this.letGoAt = slip ? now + 0.4 : Infinity;
        this.holding = true;
        this.decisions++;
        return { hold: ['b'] };
      }
    }
    if (now < this.nextAt) return null;
    const drift = Math.abs(gaussian(rng)) * profile.timingSdMs;
    this.nextAt = now + R.strokeS + (drift + profile.reactionMs * 0.1) / 1000;
    this.decisions++;
    return { press: ['a'] };
  }
}

/** Luftmatratze für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const MATRATZE_BOT_ADAPTER = kitBotAdapter(MatratzeLogic, MatratzeBot, {
  apply: (game, slot, action) => {
    if (action.hold?.includes('b')) game.hold(slot, true);
    if (action.press?.includes('a')) game.pump(slot);
    if (action.release?.includes('b')) game.hold(slot, false);
  },
});

/** Störer: pumpt immer weiter; hämmert zehnmal je Sekunde. */
export const MATRATZE_INTRUDERS = [
  kitIntruder<MatratzeLogic>('stur', 'Flickt nie', (game, slot) => {
    const me = game.mattress(slot);
    return me && game.clock.time - me.strokeAt >= R.strokeS ? { press: ['a'] } : null;
  }),
  kitIntruder<MatratzeLogic>('haemmern', 'Hämmert, flickt normal', (game, slot, normal) => {
    const action = normal.act(game);
    const me = game.mattress(slot);
    if (!me || action?.hold || action?.release || me.holding) return action;
    return game.clock.time - me.strokeAt >= 0.1 ? { press: ['a'] } : null;
  }),
];
