/**
 * Bot für Specht-Trommel: merkt sich beim Zuhören jede Note (Schwächere verwechseln einfach und
 * doppelt oder vergessen eine) und klopft sie im Takt mit seinem Zeitfehler nach.
 */
import {
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SpechtLogic } from './logic.ts';

export class SpechtBot extends TimedBot<SpechtLogic> {
  private learned = -1;

  act(game: SpechtLogic): BotAction | null {
    const { profile, rng } = this;
    if (game.echo && game.phrase.serial !== this.learned) {
      this.learned = game.phrase.serial;
      this.forgetPlans();
      for (const [index, note] of game.phrase.notes.entries()) {
        if (rng.next() < profile.lapse) continue;
        const mixedUp = rng.next() < (1 - profile.judgement) * 0.12;
        const kind = mixedUp ? (note.kind === 'a' ? 'b' : 'a') : note.kind;
        this.plan(pressTime(game.noteAt(index), profile, rng), { press: [kind] });
      }
    }
    return this.due(game.clock.time);
  }
}

/** Specht-Trommel für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SPECHT_BOT_ADAPTER = kitBotAdapter(SpechtLogic, SpechtBot, {
  apply: (game, slot, action) => {
    for (const button of action.press ?? []) game.press(slot, button);
  },
});

/** Störer: klopft nur einfach, die doppelten lässt er alle aus. */
export const SPECHT_INTRUDERS = [
  kitIntruder<SpechtLogic>('einhand', 'Einhändig (nur A)', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.press?.includes('b') ? null : action;
  }),
];
