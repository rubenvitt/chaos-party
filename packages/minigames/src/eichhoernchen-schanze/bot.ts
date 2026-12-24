/**
 * Bot für Eichhörnchen-Schanze: wartet, bis das Fähnchen steht, plant Absprung und Landung mit
 * seinem Zeitfehler. Schwächere springen, wo das Fähnchen vorher war, oder vergessen die Haltung.
 */
import {
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SCHANZE_RULES as R, SchanzeLogic } from './logic.ts';

export class SchanzeBot extends TimedBot<SchanzeLogic> {
  private heat = -1;
  private landing = -1;

  act(game: SchanzeLogic): BotAction | null {
    const { profile, rng } = this;
    const { serial, flagAt } = game.heat;
    const now = game.clock.time;
    const who = game.jumper(this.slot);
    // Nah genug, um das Fähnchen fest ins Auge zu fassen (Schwächere legen sich früher fest).
    const commits = flagAt - R.settledS - (1 - profile.awareness) * 0.6;
    if (serial !== this.heat && now >= commits) {
      this.heat = serial;
      this.forgetPlans();
      if (rng.next() >= profile.lapse)
        this.plan(pressTime(game.flagNow(), profile, rng), { press: ['a'] });
    }
    if (who?.state === 'fly' && this.landing !== serial) {
      this.landing = serial;
      if (rng.next() >= profile.lapse * 2)
        this.plan(pressTime(who.landAt, profile, rng), { press: ['a'] });
    }
    return this.due(now);
  }
}

/** Eichhörnchen-Schanze für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SCHANZE_BOT_ADAPTER = kitBotAdapter(SchanzeLogic, SchanzeBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Störer: springt immer erst an der Kante und achtet nicht auf das Fähnchen. */
export const SCHANZE_INTRUDERS = [
  kitIntruder<SchanzeLogic>('kante', 'Springt immer an der Kante', (game, slot, normal) => {
    const action = normal.act(game);
    if (game.jumper(slot)?.state !== 'run') return action;
    return game.clock.time >= game.heat.edgeAt ? { press: ['a'] } : null;
  }),
];
