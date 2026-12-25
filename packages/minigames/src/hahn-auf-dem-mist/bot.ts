/**
 * Bot für den Hahn auf dem Mist: Kletternde krallen sich fest, sobald sie die gehobenen Flügel
 * bemerken, und lassen nach dem Stoß wieder los. Der Hahn wartet, bis sich niemand krallt, täuscht
 * an und pustet, wenn viele lose oder müde sind.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RoosterLogic, type Climber } from './logic.ts';

export class RoosterBot extends KitBot<RoosterLogic> {
  private seenWind: number | null = null;
  private clingAt = Infinity;
  private letGoAt = Infinity;
  private flapAt = Infinity;
  private nextAt = 1;

  act(game: RoosterLogic): BotAction | null {
    const me = game.climber(this.slot);
    if (me) this.settle(0.1);
    return me ? this.climb(game, me) : this.crow(game);
  }

  private crow(game: RoosterLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    if (game.windingSince !== null) {
      if (now < this.flapAt) return null;
      const held = game.climbers.filter((who) => who.clinging).length;
      const all = held > 0 && held * 2 >= game.climbers.length;
      if (all && game.strength > 0.3 && game.power > 0.25 && rng.next() < profile.judgement) {
        // Alle krallen sich: warten, bis die Arme lahm werden.
        this.flapAt = now + 0.25;
        return null;
      }
      this.flapAt = Infinity;
      this.nextAt = now + 0.15 + rng.next() * 0.35;
      return { release: ['a'] };
    }
    if (now < this.nextAt || !this.looks()) return null;
    const open = game.climbers.filter((who) => !game.slides(who) && !game.isUp(who));
    const loose = open.filter((who) => !who.clinging && now >= who.safeUntil);
    const danger = loose.reduce((sum, who) => sum + who.height * who.height, 0);
    const wish = 0.35 + (1 - profile.judgement) * gaussian(rng) * 0.4;
    if (game.power < 0.35 || (danger < wish * 0.6 && loose.length < open.length)) return null;
    const feints = game.power > 0.5 && rng.next() < profile.judgement * 0.25;
    const long = 0.34 + rng.next() * 0.4;
    this.flapAt = now + (feints ? 0.1 : long);
    return { hold: ['a'] };
  }

  private climb(game: RoosterLogic, me: Climber): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    const { windingSince } = game;
    if (windingSince !== null && windingSince !== this.seenWind) {
      this.seenWind = windingSince;
      const aware = rng.next() < 0.62 + profile.awareness * 0.3;
      // Wer müde ist, spart sich das Krallen lieber auf.
      const spare = me.power < 0.3 && rng.next() < profile.judgement * 0.6;
      this.clingAt =
        aware && !spare ? now + reactionSample(rng, profile.reactionMs) / 1000 : Infinity;
    }
    if (now >= this.clingAt) {
      this.clingAt = Infinity;
      this.letGoAt = now + 1.4 - profile.judgement * 0.4;
      if (windingSince !== null) return { hold: ['a'] };
    }
    const over = windingSince === null && me.wants;
    if (over && this.letGoAt > now + 0.4)
      this.letGoAt = now + 0.1 + (rng.next() * profile.reactionMs) / 1000;
    if (!me.wants || now < this.letGoAt) return null;
    this.letGoAt = Infinity;
    return { release: ['a'] };
  }
}

/** Hahn auf dem Mist für die Fairness-Prüfung (`soloHarness`). */
export const ROOSTER_BOT_ADAPTER = kitBotAdapter(RoosterLogic, RoosterBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.release?.includes('a')) game.release(slot);
  },
});

/** Hahn pustet im festen Takt / Kletternde krallen sich im festen Takt. */
export const ROOSTER_INTRUDERS = [
  kitIntruder<RoosterLogic>('takt', 'Drückt A im festen Takt', (game) => {
    return game.clock.time % 0.9 < 0.5 ? { hold: ['a'] } : { release: ['a'] };
  }),
];
