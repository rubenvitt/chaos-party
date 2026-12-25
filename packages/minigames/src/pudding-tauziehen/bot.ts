/**
 * Bot fürs Pudding-Tauziehen: zieht im Takt und sieht den goldenen Schlag kommen. Dann ziehen die
 * einen, während die anderen sich einstemmen. Schwächere sprechen sich schlecht ab.
 */
import {
  kitBotAdapter,
  kitIntruder,
  pressTime,
  TimedBot,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { TugLogic, type Beat } from './logic.ts';

export class TugBot extends TimedBot<TugLogic> {
  private heard = -1;

  act(game: TugLogic): BotAction | null {
    const { profile, rng } = this;
    const now = game.clock.time;
    for (const beat of game.beats) {
      if (beat.id <= this.heard || beat.at > now + 0.75) continue;
      this.heard = beat.id;
      if (rng.next() < profile.lapse || game.pauseUntil > beat.at - 0.2) continue;
      this.plan(pressTime(beat.at, profile, rng), { press: [this.choose(game, beat)] });
    }
    return this.due(now);
  }

  private choose(game: TugLogic, beat: Beat): 'a' | 'b' {
    const { profile, rng } = this;
    const crew = game.crews[game.sideOf(this.slot)];
    const pair = crew.length > 1;
    if (!beat.gold) return rng.next() < 0.1 ? 'b' : 'a';
    // Goldener Schlag: zu zweit zieht eine Person, die andere hält dagegen.
    const holds = pair && crew[beat.id % 2] === this.slot;
    if (rng.next() < profile.judgement) return holds ? 'b' : 'a';
    return rng.next() < 0.35 ? 'b' : 'a';
  }
}

/** Pudding-Tauziehen für die Fairness-Prüfung (`pairHarness`). */
export const TUG_BOT_ADAPTER = kitBotAdapter(TugLogic, TugBot, {
  apply: (game, slot, action) => {
    for (const button of action.press ?? []) game.press(slot, button);
  },
});

/** Stemmt sich bei jedem Schlag nur ein. */
export const TUG_INTRUDERS = [
  kitIntruder<TugLogic>('stur', 'Stemmt sich nur ein', (game, _slot, normal) =>
    normal.act(game)?.press ? { press: ['b'] } : null,
  ),
];
