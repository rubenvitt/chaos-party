/**
 * Bot für Heißluft-Korridor: schaut, wo der Ballon gleich sein wird, und zündet, wenn das unter der
 * Mitte liegt. Vor einem bemerkten Vogel weicht er aus. Schwächere schauen seltener und gröber.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { HEISSLUFT_RULES as R, HeissluftLogic, type Balloon } from './logic.ts';

export class HeissluftBot extends KitBot<HeissluftLogic> {
  private holding = false;

  act(game: HeissluftLogic): BotAction | null {
    const me = game.balloon(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    const ahead = 0.3 + profile.judgement * 0.15;
    const { from, way } = game.gust;
    const until = from - game.clock.time;
    // Böe im Kommen: schon etwas dagegenhalten.
    const brace = until < 0.4 && until > -0.4 ? way * profile.awareness * 0.8 : 0;
    const soon = me.y + me.vy * ahead + brace + gaussian(rng) * profile.aimNoise;
    const wanted = soon < this.aim(game, me);
    if (wanted === this.holding) return null;
    this.holding = wanted;
    this.decisions++;
    return wanted ? { hold: ['a'] } : { release: ['a'] };
  }

  private aim(game: HeissluftLogic, me: Balloon): number {
    const now = game.clock.time;
    const bird = game.birds.find((other) => {
      this.senses.see(other.id, now);
      const away = me.x - other.x;
      return this.senses.noticed(other.id, now, true) && away > -0.7 && away < 4.5;
    });
    if (!bird || Math.abs(bird.y - game.middle) > R.birdHalf + game.half) return game.middle;
    const clear = R.birdHalf + 0.35;
    return bird.y > game.middle ? bird.y - clear : bird.y + clear;
  }
}

/** Heißluft-Korridor für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const HEISSLUFT_BOT_ADAPTER = kitBotAdapter(HeissluftLogic, HeissluftBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.burn(slot, true);
    if (action.press?.includes('a') || action.release?.includes('a')) game.burn(slot, false);
  },
});

/** Störer: Brenner immer an; Brenner stur im Takt, so dass der Ballon etwa schwebt. */
export const HEISSLUFT_INTRUDERS = [
  kitIntruder<HeissluftLogic>('dauerbrenner', 'Brenner immer an', () => ({ hold: ['a'] })),
  kitIntruder<HeissluftLogic>('takt', 'Schwebt stur in der Mitte', (game, slot) => {
    const me = game.balloon(slot);
    return me && me.y + me.vy * 0.4 < R.top / 2 ? { hold: ['a'] } : { release: ['a'] };
  }),
];
