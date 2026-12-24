/**
 * Bot für Schlangen-Seilspringen: springt im Takt des letzten Umlaufs. Hält die Schlange oben
 * inne, merkt er das erst nach seiner Reaktionszeit; bis dahin springen manche schon los.
 */
import {
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SEIL_RULES as R, SeilLogic } from './logic.ts';

export class SeilBot extends TimedBot<SeilLogic> {
  private turn = -1;
  private resumed = -1;

  act(game: SeilLogic): BotAction | null {
    const { profile, rng } = this;
    const { serial, from, spinS, pauseS } = game.turn;
    const now = game.clock.time;
    if (serial !== this.turn) {
      this.turn = serial;
      if (rng.next() >= profile.lapse) this.jumpFor(from + spinS);
    }
    if (game.paused) {
      this.senses.see(serial, now);
      // Wer hinsieht, bricht den geplanten Sprung ab und wartet auf den Schwung.
      if (this.senses.noticed(serial, now, true)) this.forgetPlans();
    } else if (pauseS > 0 && this.idle && this.resumed !== serial && now > from + spinS / 2) {
      this.resumed = serial;
      if (rng.next() >= profile.lapse) this.jumpFor(from + spinS + pauseS);
    }
    return this.due(now);
  }

  private jumpFor(passAt: number): void {
    this.plan(pressTime(passAt - R.airS / 2, this.profile, this.rng), { press: ['a'] });
  }
}

/** Schlangen-Seilspringen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SEIL_BOT_ADAPTER = kitBotAdapter(SeilLogic, SeilBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.jump(slot);
  },
});

/** Störer: springt stur im Takt, Finten sind ihm egal. */
export const SEIL_INTRUDERS = [
  kitIntruder<SeilLogic>('metronom', 'Metronom (ignoriert Finten)', (game, slot) => {
    const who = game.jumper(slot);
    const { from, spinS } = game.turn;
    const due = game.clock.time >= from + spinS - R.airS / 2 + 0.05;
    return due && who && who.jumpAt < from ? { press: ['a'] } : null;
  }),
];
