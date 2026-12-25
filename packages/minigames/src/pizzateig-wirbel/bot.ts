/**
 * Bot für Pizzateig-Wirbel: gibt so viel Drehung, wie zum fehlenden Stück passt, und fängt kurz vor
 * der Wunschgröße. Neulinge drehen nach Gefühl und fangen zu früh oder zu spät.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { TEIG_RULES as R, TeigLogic } from './logic.ts';

export class TeigBot extends KitBot<TeigLogic> {
  private actAt = 0;
  private goal = 1;
  private taps = 0;
  private lag = 0;
  private flying = false;

  act(game: TeigLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.tosser(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    if (me.vy === null) {
      if (this.flying) {
        this.flying = false;
        this.actAt = Math.max(now, me.readyAt) + reactionSample(rng, profile.reactionMs) / 1000;
      }
      if (now < this.actAt || now < me.readyAt) return null;
      const missing = me.want - me.size;
      // Drehung schätzen: lieber wenig, denn der Schwung läuft nach.
      const need = Math.sqrt(Math.max(0, missing) / (R.grow * 0.95));
      this.taps = Math.max(1, Math.min(4, Math.round(need + gaussian(rng) * profile.aimNoise * 2)));
      // Das Auge schätzt den Ring, und der Daumen braucht seine Zeit.
      const eye = gaussian(rng) * (0.02 + profile.aimNoise * 0.24);
      this.goal = me.want + eye;
      // Der Daumen kommt mal früher, mal später, je schneller der Teig, desto mehr macht das aus.
      this.lag = 0.05 + (gaussian(rng) * profile.timingSdMs) / 1000;
      this.flying = true;
      this.actAt = now + 0.2;
      this.decisions++;
      return { press: ['a'] };
    }
    if (now < this.actAt) return null;
    if (this.taps === 0 && me.size + this.lag * me.spin ** 2 * R.grow >= this.goal) {
      this.actAt = now + 0.3;
      return { press: ['a'] };
    }
    if (this.taps <= 0) return null;
    this.taps--;
    this.actAt = now + 0.11 + profile.reactionMs / 9000;
    return { press: ['b'] };
  }
}

export const TEIG_BOT_ADAPTER = kitBotAdapter(TeigLogic, TeigBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.toss(slot);
    if (press?.includes('b')) game.spin(slot);
  },
});

export const TEIG_INTRUDERS = [
  kitIntruder<TeigLogic>('wirbler', 'Dreht immer mit voller Kraft', (game, slot, normal) => {
    const me = game.tosser(slot);
    return me?.vy != null && me.spin < 3.4 ? { press: ['b'] } : normal.act(game);
  }),
];
