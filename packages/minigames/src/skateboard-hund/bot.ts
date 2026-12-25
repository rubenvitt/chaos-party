/**
 * Bot für Skateboard-Hund: drückt A mit dem Zeitfehler seines Profils an der Kante, nimmt sich
 * Drehungen vor, die in den Flug passen, und lässt den Stick rechtzeitig los. Neulinge
 * verschätzen sich beim Vorhaben und beim Loslassen.
 */
import {
  TimedBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { DogLogic, PIPE_RULES } from './logic.ts';

const R = PIPE_RULES;
const FULL = Math.PI * 2;

export class DogBot extends TimedBot<DogLogic> {
  private since = -1;
  private rolled = -1;

  act(game: DogLogic): BotAction | null {
    const me = game.dog(this.slot);
    if (!me) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    if (me.phase === 'roll' && this.rolled !== me.since) {
      this.rolled = me.since;
      if (rng.next() > profile.lapse * 1.5) {
        this.plan(pressTime(me.until, profile, rng), { press: ['a'] });
      }
    }
    if (me.phase === 'air' && this.since !== me.since) {
      this.since = me.since;
      this.spin(me.since, me.until);
    }
    return this.due(now);
  }

  private spin(since: number, until: number): void {
    const { profile, rng } = this;
    const react = 0.04 + (profile.reactionMs / 1000) * 0.2;
    const lag = 1 / R.spinPull;
    const room = until - since - react - lag * 1.5;
    const guess = room + gaussian(rng) * (1 - profile.judgement) * 0.2;
    const turns = Math.max(0, Math.min(3, Math.floor((guess * R.spin) / FULL)));
    if (turns === 0) return;
    const hold = (turns * FULL) / R.spin + (gaussian(rng) * (40 + profile.timingSdMs * 0.5)) / 1000;
    const way = rng.next() < 0.5 ? -1 : 1;
    this.plan(since + react, { stick: { x: way, y: 0 } });
    this.plan(since + react + Math.max(0.1, hold), { stick: { x: 0, y: 0 } });
  }
}

export const DOG_BOT_ADAPTER = kitBotAdapter(DogLogic, DogBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.steer(slot, stick.x);
    if (press?.includes('a')) game.press(slot);
  },
});

export const DOG_INTRUDERS = [
  kitIntruder<DogLogic>('kreisel', 'Dreht immer', () => ({ stick: { x: 1, y: 0 } })),
  kitIntruder<DogLogic>('brav', 'Dreht nie', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.press ? { press: action.press } : null;
  }),
];
