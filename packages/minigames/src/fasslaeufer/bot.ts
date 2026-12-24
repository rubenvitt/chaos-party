/**
 * Bot für Fassläufer: hält das Tempo knapp unter der Grenze und springt, sobald der Abstand passt.
 * Gute Bots trauen sich näher heran, schwache bremsen zu spät oder springen auf gut Glück.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { FASS_RULES, FassLogic } from './logic.ts';

const R = FASS_RULES;

export class FassBot extends KitBot<FassLogic> {
  private barrel = -1;
  private jumpAt = 0;
  private limit = 0;
  /** Letzter Druck: Was unterwegs ist, drückt er nicht noch einmal. */
  private sentAt = -1;

  act(game: FassLogic): BotAction | null {
    const me = game.rider(this.slot);
    const now = game.clock.time;
    const { profile, rng } = this;
    if (!me || game.inAir(me) || now < this.sentAt + 0.16) return null;
    if (game.inWater(me)) {
      this.barrel = -1;
      return null;
    }
    if (me.resting) return this.send(now);
    if (this.barrel !== me.barrel) {
      this.barrel = me.barrel;
      this.decisions++;
      const miss = 0.7 - profile.judgement * 0.4;
      this.jumpAt = Math.max(R.crash, 1.75 + miss * 0.5 + gaussian(rng) * miss * 0.9);
      this.limit = R.slipAt - 1 - miss * 1.2 + gaussian(rng) * miss * 1.3;
    }
    // Der Druck kommt erst nach seiner Reaktionszeit an, so weit rollt er noch.
    const lag = (profile.reactionMs / 1000) * 0.25;
    const gap = me.gap - (me.speed - R.drift) * lag;
    if (gap <= this.jumpAt) return this.send(now);
    // In Reichweite wäre jeder Schritt schon der Sprung.
    if (gap <= R.reach) return null;
    return me.speed + R.pull * lag > this.limit ? this.send(now) : null;
  }

  private send(now: number): BotAction {
    this.sentAt = now;
    return { press: ['a'] };
  }
}

/** Fassläufer für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FASS_BOT_ADAPTER = kitBotAdapter(FassLogic, FassBot, {
  apply: (game, slot, { hold, press }) => {
    if (hold?.includes('a') || press?.includes('a')) game.press(slot);
  },
});

export const FASS_INTRUDERS = [
  kitIntruder<FassLogic>('takter', 'Tippt stur zweimal je Sekunde', (game) => {
    return Math.floor(game.clock.time * 60) % 30 === 0 ? { press: ['a'] } : null;
  }),
  kitIntruder<FassLogic>('raser', 'Bremst nie, springt beim ersten Grün', (game, slot) => {
    const me = game.rider(slot);
    return me && (me.resting || game.inReach(me)) ? { press: ['a'] } : null;
  }),
];
