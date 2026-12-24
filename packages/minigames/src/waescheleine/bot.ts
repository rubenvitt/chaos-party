/**
 * Bot für Wäscheleine im Wind: schätzt den Durchgang beim jetzigen Wind und plant den Griff.
 * Dreht der Wind, plant er erst nach seiner Reaktionszeit um; kurz vor dem Griff ist es zu spät.
 */
import {
  LAG_RULES,
  TimedBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { LeineLogic } from './logic.ts';

export class LeineBot extends TimedBot<LeineLogic> {
  private target = -1;
  private skips = false;
  private error = 0;
  /** Wind, mit dem der Bot gerade rechnet, und seit wann ein anderer weht. */
  private felt = 1;
  private gust = 0;
  private gustWind = 1;

  act(game: LeineLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    if (game.wind !== this.gustWind) {
      this.gustWind = game.wind;
      this.senses.see(++this.gust, now);
    }
    if (this.gust === 0 || this.senses.noticed(this.gust, now)) this.felt = game.wind;
    const piece = game.pieces.find((entry) => entry.id > this.target && entry.passedAt === null);
    const last = game.pieces.find((entry) => entry.id === this.target);
    if (last?.passedAt !== null) {
      if (!this.idle || !piece) return this.due(now);
      this.target = piece.id;
      this.skips = rng.next() < profile.lapse;
      this.error = (gaussian(rng) * profile.timingSdMs) / 1000;
    }
    const aim = game.pieces.find((entry) => entry.id === this.target);
    if (aim?.passedAt !== null || this.skips) return this.due(now);
    const eta = ((aim.at - game.travelled) / game.speed) * (game.wind / this.felt);
    this.forgetPlans();
    this.plan(now + Math.max(0, eta) + LAG_RULES.startS + this.error, { press: ['a'] });
    return this.due(now);
  }
}

/** Wäscheleine im Wind für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const LEINE_BOT_ADAPTER = kitBotAdapter(LeineLogic, LeineBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.clip(slot);
  },
});

/** Störer: klammert nur Laken. */
export const LEINE_INTRUDERS = [
  kitIntruder<LeineLogic>('laken', 'Nur Laken', (game, _slot, normal) => {
    const action = normal.act(game);
    const near = [...game.pieces].sort(
      (a, b) => Math.abs(a.at - game.travelled) - Math.abs(b.at - game.travelled),
    )[0];
    return near?.kind === 'laken' ? action : null;
  }),
];
