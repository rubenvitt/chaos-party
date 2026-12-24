/**
 * Bot für Mühlrad-Mehl: mahlt mit kurzen Drücken und bindet zu, sobald ihm die nächste Portion zu
 * riskant ist. Gutes Urteil liest dafür das Mühlrad, schwaches bindet mal zu früh, mal zu spät.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { MEHL_RULES as R, MehlLogic } from './logic.ts';

export class MehlBot extends KitBot<MehlLogic> {
  private nextAt = 0.3;
  private upAt: number | null = null;
  private tying = false;
  private goal = 85;
  private sacks = -1;

  act(game: MehlLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.miller(this.slot);
    const now = game.clock.time;
    if (!me) return null;
    if (this.tying && me.pressedAt === null) {
      this.tying = false;
      this.nextAt = now + profile.reactionMs / 2500;
      return { release: ['a'] };
    }
    if (this.upAt !== null) {
      if (now < this.upAt) return null;
      this.upAt = null;
      return { release: ['a'] };
    }
    if (this.tying || now < Math.max(this.nextAt, me.sweepUntil)) return null;
    if (me.sacks !== this.sacks) {
      this.sacks = me.sacks;
      // Wie voll soll dieser Sack werden? Schwächere greifen daneben.
      this.goal = 88 + gaussian(rng) * (1 - profile.judgement) * 22;
    }
    this.decisions++;
    const portion = R.flow[game.gear] * (1 + R.spread * 0.6);
    const reads = rng.next() < profile.judgement;
    const risky = reads && me.fill + portion > R.burst;
    if (me.fill >= this.goal || (risky && me.fill > 55)) {
      this.tying = true;
      return { hold: ['a'] };
    }
    const drift = Math.abs(gaussian(rng)) * profile.timingSdMs;
    this.upAt = now + 0.08;
    this.nextAt = now + R.grindS + (drift + profile.reactionMs * 0.1) / 1000;
    return { hold: ['a'] };
  }
}

/** Mühlrad-Mehl für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const MEHL_BOT_ADAPTER = kitBotAdapter(MehlLogic, MehlBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.press?.includes('a') || action.release?.includes('a')) game.release(slot);
  },
});

/** Mahlt gleichmäßig und bindet ab `limit` Kilo zu, ohne aufs Mühlrad zu achten. */
const fixed = (id: string, label: string, limit: number) =>
  kitIntruder<MehlLogic>(id, label, (game, slot) => {
    const me = game.miller(slot);
    if (!me) return null;
    const now = game.clock.time;
    if (me.fill >= limit) return me.pressedAt === null ? { hold: ['a'] } : null;
    if (me.pressedAt !== null) return { release: ['a'] };
    return now - me.groundAt >= R.grindS ? { hold: ['a'] } : null;
  });
export const MEHL_INTRUDERS = [
  fixed('klein', 'Lauter kleine Säcke (ab 35)', 35),
  fixed('gierig', 'Gierig (ab 95)', 95),
];
