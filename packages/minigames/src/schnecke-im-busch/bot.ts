/**
 * Bot für Schnecke im Busch: rechnet aus den beiden Lichtblitzen hoch, wann sie herauskommt, und
 * hält umso mehr Sicherheitsabstand, je schlechter er schätzt. Wer die Blitze verpasst, rät.
 */
import {
  gaussian,
  kitBotAdapter,
  kitIntruder,
  TimedBot,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SCHNECKE_RULES as R, SchneckeLogic } from './logic.ts';

export class SchneckeBot extends TimedBot<SchneckeLogic> {
  private bush = -1;
  private seen = 0;

  act(game: SchneckeLogic): BotAction | null {
    const { bush } = game;
    const now = game.clock.time;
    const { profile, rng } = this;
    if (!bush || !game.hidden) return null;
    if (this.bush !== game.at) {
      this.bush = game.at;
      this.seen = 0;
      this.forgetPlans();
      // Ohne weitere Hinweise: so schnell wie draußen.
      this.aim(now + (R.bushHalf * 2) / R.speed, 0.5);
    }
    const { glint } = game;
    if (glint !== null && glint >= this.seen) {
      this.seen = glint + 1;
      if (rng.next() < 0.35 + profile.awareness * 0.65) {
        const start = glint === 0 ? bush.enterAt : bush.glints[0];
        const [first, second] = R.gaps;
        const done = glint === 0 ? first : second - first;
        const pace = ((bush.glints[glint] ?? now) - start) / done;
        this.forgetPlans();
        this.aim((bush.glints[glint] ?? now) + pace * (1 - (R.gaps[glint] ?? first)), 0.18);
      }
    }
    return this.due(now);
  }

  private aim(leaveAt: number, doubt: number): void {
    const { profile, rng } = this;
    const blur = doubt * (0.35 + (1 - profile.judgement) * 1.9);
    const margin = 0.1 + (1 - profile.judgement) * 0.45;
    this.plan(leaveAt - margin + gaussian(rng) * blur, { press: ['a'] });
  }
}

/** Schnecke im Busch für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const SCHNECKE_BOT_ADAPTER = kitBotAdapter(SchneckeLogic, SchneckeBot, {
  apply: (game, slot, { press }) => {
    if (press?.includes('a')) game.press(slot);
  },
});

export const SCHNECKE_INTRUDERS = [
  kitIntruder<SchneckeLogic>('blitz', 'Drückt sofort beim zweiten Glitzern', (game) => {
    return game.glint === 1 ? { press: ['a'] } : null;
  }),
];
