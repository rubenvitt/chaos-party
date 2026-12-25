/**
 * Bot für die Schneefestung: Werfende suchen ein Loch, vor dem niemand steht, sonst das dünnste
 * Mauerstück. Die Einzelne läuft bemerkten Bällen entgegen und flickt in den Pausen.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SNOW_RULES as R, SnowLogic, type Segment, type Thrower } from './logic.ts';

export class SnowBot extends KitBot<SnowLogic> {
  private goal: Segment | null = null;
  private goalUntil = 0;
  private off = 0;

  act(game: SnowLogic): BotAction | null {
    const now = game.clock.time;
    const me = game.thrower(this.slot);
    if (!me) this.settle(0.4, 0.1);
    if (!me) for (const ball of game.balls) this.senses.see(ball.id, now);
    if (!this.looks()) return null;
    return me ? this.attack(game, me, now) : this.defend(game, now);
  }

  private attack(game: SnowLogic, me: Thrower, now: number): BotAction {
    const { profile, rng } = this;
    if (!this.goal || now > this.goalUntil) {
      const worth = (segment: Segment) => {
        const guarded = Math.abs(game.guard.x - segment.x);
        const hat = game.hasHat(segment) ? 1 : -4 * profile.judgement;
        const open =
          segment.bricks === 0 ? 2 + hat + Math.min(3, guarded * 1.4) - 1 : -segment.bricks;
        // Verteilt werfen: Dann kann sie nicht überall sein.
        const crowd = game.throwers.some(
          (who) => who !== me && Math.abs(who.x - segment.x) < Math.abs(me.x - segment.x) + 0.2,
        );
        return open - (crowd ? 2 * profile.judgement : 0) - Math.abs(segment.x - me.x) * 0.8;
      };
      const best = [...game.wall].sort((a, b) => worth(b) - worth(a))[0] ?? null;
      this.goal = rng.next() < profile.judgement ? best : rng.pick(game.wall);
      this.goalUntil = now + 1.6 + rng.next() * 0.6;
      this.off = gaussian(rng) * profile.aimNoise * 4.5;
    }
    const { goal } = this;
    if (!goal) return { stick: { x: 0, y: 0 } };
    const x = goal.x + this.off;
    const gap = x - me.x;
    if (Math.abs(gap) > 0.3 || now < me.readyAt) {
      return { stick: stickOnto(me, { x, z: 0 }, profile, rng, R.walk) };
    }
    if (rng.next() < profile.lapse * 3) return { stick: { x: 0, y: 0 } };
    this.goalUntil = 0;
    // Steht sie schon im Loch, lieber woanders werfen.
    const guarded = goal.bricks === 0 && Math.abs(game.guard.x - goal.x) < 0.8;
    if (guarded && rng.next() < profile.judgement * 0.6) return { stick: { x: 0, y: 0 } };
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  private defend(game: SnowLogic, now: number): BotAction {
    const { profile, rng } = this;
    const { guard, wall } = game;
    const danger = game.balls
      .filter((ball) => this.senses.noticed(ball.id, now) && ball.z < R.laneZ)
      .map((ball) => {
        const t = (R.laneZ - ball.z) / R.ball;
        return { t, x: ball.x + ball.vx * t };
      })
      .filter(({ x }) => {
        const segment = [...wall].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
        return segment?.bricks === 0;
      })
      .sort((a, b) => a.t - b.t)[0];
    if (danger && Math.abs(danger.x - guard.x) < 2.6) {
      const stick = stickOnto({ x: guard.x, z: 0 }, { x: danger.x, z: 0 }, profile, rng, 4.4);
      return { stick, release: ['a'] };
    }
    const holes = wall
      .filter((segment) => segment.bricks < R.bricks)
      .sort((a, b) => cost(a, guard.x) - cost(b, guard.x));
    const next = game.snow > 0 ? holes[0] : wall.find(({ bricks }) => bricks === 0);
    const spot = next ?? { x: 0 };
    if (Math.abs(spot.x - guard.x) > 0.6) {
      const stick = stickOnto({ x: guard.x, z: 0 }, { x: spot.x, z: 0 }, profile, rng, 4.4);
      return { stick, release: ['a'] };
    }
    const patches = game.snow > 0 && next !== undefined;
    return patches ? { stick: { x: 0, y: 0 }, hold: ['a'] } : { stick: { x: 0, y: 0 } };
  }
}

/** Löcher zuerst, sonst das nächste dünne Stück. */
const cost = (segment: Segment, x: number) => segment.bricks * 2 + Math.abs(segment.x - x) * 0.6;

/** Schneefestung für die Fairness-Prüfung (`soloHarness`). */
export const SNOW_BOT_ADAPTER = kitBotAdapter(SnowLogic, SnowBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.release?.includes('a')) game.release(slot);
  },
});

/** Steht nur da: flickt vor sich hin / wirft immer geradeaus. */
export const SNOW_INTRUDERS = [
  kitIntruder<SnowLogic>('stehend', 'Steht nur da und drückt A', () => ({
    stick: { x: 0, y: 0 },
    hold: ['a'],
  })),
];
