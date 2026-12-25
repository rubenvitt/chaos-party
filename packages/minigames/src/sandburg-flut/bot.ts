/**
 * Bot der Sandburg-Flut: schaufelt, lässt den Eimer nahe am Rand los und gräbt nur dann einen
 * Graben, wenn die eigene Mauer für die Welle nicht reicht. Schwächere lassen zu früh oder zu spät
 * los und schätzen die Welle schlechter ein.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SAND_RULES as R, SandLogic } from './logic.ts';

export class SandBot extends KitBot<SandLogic> {
  private dropAt = 0;
  private pauseUntil = 0.4;
  private judged = -1;

  act(game: SandLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.section(this.slot);
    const now = game.clock.time;
    if (!me) return null;
    if (me.fillFrom !== null) {
      if (now < this.dropAt) return null;
      this.pauseUntil = now + (profile.reactionMs / 1000) * (0.5 + rng.next() * 0.5);
      return { release: ['a'] };
    }
    const left = game.hitAt - now;
    if (this.judged !== game.waves && left < 0.9 + profile.judgement * 0.4) {
      this.judged = game.waves;
      const guess = game.impact(me) * (1 + gaussian(rng) * (1 - profile.judgement) * 0.5);
      if (me.wall < guess && rng.next() > profile.lapse) {
        this.decisions++;
        return { press: ['b'] };
      }
    }
    if (now < this.pauseUntil || now < me.busyUntil) return null;
    this.decisions++;
    // Ziel knapp über „voll“, mit dem Zeitfehler des Profils.
    const aim = 1.08 + (gaussian(rng) * profile.timingSdMs * 1.5) / 1000 / R.fillS;
    this.dropAt = now + Math.max(0.3, aim) * R.fillS;
    return { hold: ['a'] };
  }
}

export const SAND_BOT_ADAPTER = kitBotAdapter(SandLogic, SandBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('b')) game.dig(slot);
    if (action.hold?.includes('a')) game.hold(slot);
    if (action.release?.includes('a')) game.release(slot);
    if (action.press?.includes('a')) {
      game.hold(slot);
      game.release(slot);
    }
  },
});

/** Gräbt vor jeder Welle, ob nötig oder nicht. */
export const SAND_INTRUDERS = [
  kitIntruder<SandLogic>('graben', 'Immer Graben', (game, slot, normal) => {
    const me = game.section(slot);
    const action = normal.act(game);
    if (!me || me.ditch || me.fillFrom !== null || game.hitAt - game.clock.time > 1.5)
      return action;
    return { ...action, press: ['b'] };
  }),
];
