/**
 * Bot für den Taktstock-Kanon: Der Dirigent wechselt oft und täuscht kurz vor dem Schlag an. Das
 * Orchester merkt sich die Schläge; bei zwei Schlägen Abstand und nach Finten verrutscht es eher.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { BatonLogic, DIRECTIONS } from './logic.ts';

const stickOf = (dir: number) => DIRECTIONS[dir as 0 | 1 | 2 | 3];

export class BatonBot extends KitBot<BatonLogic> {
  private beat = -1;
  private plan = 0;
  private actAt = 0;
  private feintAt = Infinity;
  private done = false;

  act(game: BatonLogic): BotAction | null {
    const now = game.clock.time;
    if (game.score.length !== this.beat) {
      this.beat = game.score.length;
      this.done = false;
      if (this.slot === game.solo) this.compose(game, now);
      else this.recall(game, now);
    }
    if (now >= this.feintAt) {
      this.feintAt = Infinity;
      return { stick: stickOf((this.plan + 1 + this.rng.int(0, 2)) % 4) };
    }
    if (this.done || now < this.actAt) return null;
    this.done = true;
    return this.plan < 0 ? { stick: { x: 0, y: 0 } } : { stick: stickOf(this.plan) };
  }

  /** Nächstes Zeichen: selten dasselbe wie zuletzt, oft mit Finte. */
  private compose(game: BatonLogic, now: number): void {
    const { profile, rng } = this;
    const last = game.score[game.score.length - 1] ?? 0;
    const repeats = rng.next() > 0.6 + profile.judgement * 0.3;
    this.plan = repeats ? last : (last + rng.int(1, 3)) % 4;
    const left = game.nextBeatAt - now;
    const late = 0.24 + profile.reactionMs / 2500 + Math.abs(gaussian(rng)) * 0.06;
    this.feintAt = rng.next() < 0.3 + profile.judgement * 0.4 ? now + left * 0.35 : Infinity;
    const slips = rng.next() < profile.lapse * 0.5;
    this.actAt = now + left - late + (slips ? 0.6 : 0);
  }

  private recall(game: BatonLogic, now: number): void {
    const { profile, rng } = this;
    const wanted = game.due;
    const [now1, before] = [game.score[game.score.length - 1], game.score[game.score.length - 2]];
    const muddled = wanted !== undefined && now1 !== before;
    const forgets = 0.16 + (1 - profile.judgement) * (game.lag === 1 ? 0.12 : 0.36);
    const slip = forgets * (game.feinted ? 1.4 : 1);
    this.actAt = now + (profile.reactionMs / 1000) * (0.8 + rng.next() * 0.7);
    this.plan = wanted ?? 0;
    if (muddled && rng.next() < slip) this.plan = (game.lag === 1 ? rng.int(0, 3) : now1) ?? 0;
  }
}

/** Taktstock-Kanon für die Fairness-Prüfung (`soloHarness`). */
export const BATON_BOT_ADAPTER = kitBotAdapter(BatonLogic, BatonBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Zeigt bzw. spielt immer nur nach oben. */
export const BATON_INTRUDERS = [
  kitIntruder<BatonLogic>('stur', 'Zeigt oder spielt immer nur oben', () => ({
    stick: { x: 0, y: 1 },
  })),
];
