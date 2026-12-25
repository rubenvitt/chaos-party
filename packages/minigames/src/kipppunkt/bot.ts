/**
 * Bot für Kipppunkt: schätzt den Schwerpunkt (Eisen unterschätzt er leicht) und drückt, wenn der
 * Keil das zweite Mal dort vorbeikommt, mit dem Zeitfehler seines Profils.
 */
import {
  gaussian,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  TimedBot,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { balanceOf, KIPP_RULES as R, KippLogic } from './logic.ts';

export class KippBot extends TimedBot<KippLogic> {
  private round = -1;

  act(game: KippLogic): BotAction | null {
    const me = game.tester(this.slot);
    if (!me || game.rounds.phase !== 'fragen') return null;
    const now = game.clock.time;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.forgetPlans();
      const at = this.moment(game, now);
      if (this.rng.next() >= this.profile.lapse * 0.5) {
        this.plan(pressTime(at, this.profile, this.rng), { press: ['a'] });
      }
    }
    return this.due(now);
  }

  private moment(game: KippLogic, now: number): number {
    const { profile, rng } = this;
    const { oddity } = game;
    if (!oddity) return now + 1;
    const blur = 0.03 + (1 - profile.judgement) * 0.42;
    // Ohne Blick für das Eisen liegt er näher an der bloßen Form.
    const plain = { ...oddity, lumps: oddity.lumps.map(({ h, w, x, y }) => ({ h, w, x, y })) };
    const seen = balanceOf(plain) * game.flip;
    const trust = Math.min(1, profile.judgement + 0.1);
    const spot = seen + (game.balance - seen) * trust + gaussian(rng) * blur;
    const goal = Math.max(-R.reach + 0.05, Math.min(R.reach - 0.05, spot));
    const from = now + 0.5 + (profile.reactionMs / 1000) * (1 + rng.next());
    let before = game.wedgeAt(from) - goal;
    for (let at = from; at < from + 5; at += 0.01) {
      const gap = game.wedgeAt(at) - goal;
      if (Math.sign(gap) !== Math.sign(before)) return at;
      before = gap;
    }
    return from;
  }
}

/** Kipppunkt für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KIPP_BOT_ADAPTER = kitBotAdapter(KippLogic, KippBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.stop(slot);
  },
});

export const KIPP_INTRUDERS = [
  kitIntruder<KippLogic>('mitte', 'Stoppt immer genau in der Mitte', (game) => {
    return Math.abs(game.wedgeAt(game.clock.time)) < 0.04 ? { press: ['a'] } : null;
  }),
];
