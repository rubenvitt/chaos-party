/**
 * Bot für Schafe zählen: verzählt sich umso mehr, je größer die Herde ist, und hält manchen Wolf
 * für ein Schaf. Danach dreht er das Rad auf seine Zahl und legt fest.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  steerDial,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SCHAFE_RULES as R, SchafeLogic } from './logic.ts';

export class SchafeBot extends KitBot<SchafeLogic> {
  private round = -1;
  private target = 0;
  private beat = false;
  private thinkUntil = 0;

  act(game: SchafeLogic): BotAction | null {
    const dial = game.dial(this.slot);
    if (!dial || game.rounds.phase !== 'fragen' || dial.locked || !this.looks()) return null;
    const now = game.clock.time;
    if (this.round !== game.rounds.round) {
      this.round = game.rounds.round;
      this.target = this.count(game);
      this.thinkUntil = now + this.profile.reactionMs / 1000;
      this.decisions++;
    }
    if (now < this.thinkUntil) return null;
    if (dial.value === this.target) return { stick: { x: 0, y: 0 }, press: ['a'] };
    this.beat = !this.beat;
    return { stick: { x: steerDial(dial, this.target, this.beat), y: 0 } };
  }

  private count(game: SchafeLogic): number {
    const { profile, rng } = this;
    if (rng.next() < profile.lapse * 0.5) return R.dial.start;
    const fooled = game.herd.filter(
      ({ wolf }) => wolf && rng.next() > 0.25 + profile.awareness * 0.7,
    );
    const blur = 0.02 + (1 - profile.judgement) * 0.17;
    const seen = game.sheep + fooled.length;
    return Math.max(1, Math.round(seen * (1 + gaussian(rng) * blur)));
  }
}

/** Schafe zählen für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SCHAFE_BOT_ADAPTER = kitBotAdapter(SchafeLogic, SchafeBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.turn(slot, stick.x, stick.y);
    if (press?.includes('a')) game.lock(slot);
  },
});

export const SCHAFE_INTRUDERS = [
  kitIntruder<SchafeLogic>('mitte', 'Zählt nie und nimmt eine mittlere Zahl', (game, slot) => {
    const dial = game.dial(slot);
    if (!dial || game.rounds.phase !== 'fragen' || dial.locked) return null;
    return dial.value < 16 ? { stick: { x: 1, y: 0 } } : { stick: { x: 0, y: 0 }, press: ['a'] };
  }),
];
