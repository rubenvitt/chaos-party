/**
 * Bot für Klippen-Bremse: schätzt, wo er stehen bliebe, und hält die Bremse ab dem richtigen Punkt.
 * Der Fehler liegt im Zeitpunkt; Butter übersieht, wer nicht aufpasst.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { BREMS_RULES as R, BremsLogic } from './logic.ts';

export class BremsBot extends KitBot<BremsLogic> {
  private run = -1;
  private lateS = 0;
  private margin = 0;
  private blind = false;

  act(game: BremsLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.car(this.slot);
    if (!me) return null;
    if (me.state !== 'rollt') return me.braking ? { release: ['a'] } : null;
    if (this.run !== game.run) {
      this.run = game.run;
      this.lateS = (gaussian(rng) * profile.timingSdMs * 1.3) / 1000;
      this.margin = 0.25 + profile.timingSdMs * 0.006;
      this.blind = rng.next() > profile.awareness;
    }
    if (me.braking) return null;
    const at = me.at - this.lateS * me.speed;
    const stop = this.blind ? at + me.speed ** 2 / (2 * R.brake) : game.stopsAt(at, me.speed);
    if (stop < -this.margin) return null;
    this.decisions++;
    return { hold: ['a'] };
  }
}

/** Klippen-Bremse für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const BREMS_BOT_ADAPTER = kitBotAdapter(BremsLogic, BremsBot, {
  apply: (game, slot, { press, hold, release }) => {
    if (press?.includes('a') || hold?.includes('a')) game.setBrake(slot, true);
    if (release?.includes('a')) game.setBrake(slot, false);
  },
});

export const BREMS_INTRUDERS = [
  kitIntruder<BremsLogic>('dauerbremse', 'Bremst sofort und bleibt stehen', () => {
    return { hold: ['a'] };
  }),
  kitIntruder<BremsLogic>('bleifuss', 'Bremst nie', () => ({ release: ['a'] })),
  kitIntruder<BremsLogic>('immergleich', 'Bremst immer an derselben Stelle', (game, slot) => {
    return (game.car(slot)?.at ?? 0) > -2.6 ? { hold: ['a'] } : { release: ['a'] };
  }),
];
