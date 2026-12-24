/**
 * Bot für Glockenspiel-Kette: sieht, wohin der Funke springt, und läutet zur Landung, wenn es die
 * eigene Glocke ist. Schwächere verwechseln manchmal eine fremde Glocke mit der eigenen.
 */
import {
  TimedBot,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { GlockenLogic } from './logic.ts';

export class GlockenBot extends TimedBot<GlockenLogic> {
  private seen = -1;

  act(game: GlockenLogic): BotAction | null {
    const { profile, rng } = this;
    const next = game.next;
    if (next && next.id !== this.seen) {
      this.seen = next.id;
      const mine = next.owner === this.slot;
      const rings = mine ? rng.next() >= profile.lapse : rng.next() < profile.falseStart * 0.06;
      if (rings) this.plan(pressTime(next.at, profile, rng), { press: ['a'] });
    }
    return this.due(game.clock.time);
  }
}

/** Glockenspiel-Kette für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const GLOCKEN_BOT_ADAPTER = kitBotAdapter(GlockenLogic, GlockenBot, {
  apply: (game, slot, action) => {
    if (action.press?.includes('a')) game.ring(slot);
  },
});

/** Störer: läutet nur, solange die Kette noch nichts einbringt, und lässt sie dann reißen. */
export const GLOCKEN_INTRUDERS = [
  kitIntruder<GlockenLogic>('saboteur', 'Saboteur (reißt die Kette)', (game, _slot, normal) => {
    const action = normal.act(game);
    return game.chain >= 4 ? null : action;
  }),
];
