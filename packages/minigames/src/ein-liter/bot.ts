/**
 * Bot für Ein Liter: schätzt den Pegel und lässt vorher los, weil der Hahn nachläuft. Sein Schätzfehler
 * wächst, je krummer das Gefäß ist und je schlechter sein Urteil; fehlt viel, tippt er noch einmal nach.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { LITER_RULES as R, LiterLogic } from './logic.ts';

export class LiterBot extends KitBot<LiterLogic> {
  private round = -1;
  private target = 0;
  private startAt = 0;
  private topUp = false;

  act(game: LiterLogic): BotAction | null {
    const glass = game.glass(this.slot);
    if (!glass) return null;
    if (game.rounds.phase !== 'fragen') return glass.holding ? { release: ['a'] } : null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.startAt = now + profile.reactionMs / 1000;
      this.topUp = rng.next() < profile.awareness;
      this.target = this.guess(game);
      this.decisions++;
    }
    const drip = (game.flow * R.valveS) / 2;
    if (glass.holding) {
      const early =
        this.target - drip + ((gaussian(rng) * profile.timingSdMs) / 1000) * game.flow * 0.3;
      return glass.ml >= early ? { release: ['a'] } : null;
    }
    if (now < this.startAt || glass.valve > 0) return null;
    if (glass.ml === 0) return { hold: ['a'] };
    if (!this.topUp || this.target - glass.ml < 70 || game.rounds.leftS(now) < 0.6) return null;
    this.topUp = false;
    this.decisions++;
    return { hold: ['a'] };
  }

  private guess(game: LiterLogic): number {
    const { profile, rng } = this;
    const { radii } = game.shape;
    const bend = Math.max(...radii) / Math.min(...radii);
    const blur = 25 + (1 - profile.judgement) * 190 * (0.7 + Math.min(4, bend) * 0.15);
    return Math.max(250, R.goal - 10 + gaussian(rng) * blur);
  }
}

/** Ein Liter für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const LITER_BOT_ADAPTER = kitBotAdapter(LiterLogic, LiterBot, {
  apply: (game, slot, { hold, press, release }) => {
    if (hold?.includes('a')) game.hold(slot, true);
    if (press?.includes('a')) {
      game.hold(slot, true);
      if (!hold?.includes('a')) game.hold(slot, false);
    }
    if (release?.includes('a')) game.hold(slot, false);
  },
});

export const LITER_INTRUDERS = [
  kitIntruder<LiterLogic>('voll', 'Hält A, bis die Zeit um ist', () => ({ hold: ['a'] })),
  kitIntruder<LiterLogic>('skala', 'Hört auf, wo die Skala aufhört', (game, slot) => {
    const glass = game.glass(slot);
    if (!glass) return null;
    return glass.ml < 480 ? { hold: ['a'] } : { release: ['a'] };
  }),
];
