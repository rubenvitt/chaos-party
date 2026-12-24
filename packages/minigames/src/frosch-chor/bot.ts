/**
 * Bot für Frosch-Chor: sieht jede Welle kommen, plant Einsatz und Ausklang mit seinem Zeitfehler
 * und verschläft je nach Können manchen Ton.
 */
import {
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { FroschLogic } from './logic.ts';

export class FroschBot extends TimedBot<FroschLogic> {
  private seen = -1;

  act(game: FroschLogic): BotAction | null {
    const { profile, rng } = this;
    for (const tone of game.tones) {
      if (tone.id <= this.seen) continue;
      this.seen = tone.id;
      if (rng.next() < profile.lapse) continue;
      const at = pressTime(tone.at, profile, rng);
      if (tone.until === null) this.plan(at, { press: ['a'] });
      else {
        this.plan(at, { hold: ['a'] });
        this.plan(Math.max(at + 0.1, pressTime(tone.until, profile, rng)), { release: ['a'] });
      }
    }
    return this.due(game.clock.time);
  }
}

/** Frosch-Chor für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const FROSCH_BOT_ADAPTER = kitBotAdapter(FroschLogic, FroschBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.press?.includes('a') || action.release?.includes('a')) game.release(slot);
  },
});

/** Störer: hält keinen Ton aus. */
export const FROSCH_INTRUDERS = [
  kitIntruder<FroschLogic>('kurzatmig', 'Kurzatmig (hält nie)', (game, _slot, normal) => {
    const action = normal.act(game);
    if (action?.release) return null;
    return action?.hold ? { press: action.hold } : action;
  }),
];
