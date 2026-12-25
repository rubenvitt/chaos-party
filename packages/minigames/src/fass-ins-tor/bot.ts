/**
 * Bot für „Fass ins Tor“: läuft hinter das Fass, holt Anlauf und drückt an dem Ende, das zurückliegt.
 * So dreht sich das Fass zum Tor. Schwächere drücken weiter, obwohl der Schwung weg ist.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { BARREL_RULES as R, BarrelLogic, type Pusher } from './logic.ts';

export class BarrelBot extends KitBot<BarrelLogic> {
  /** Läuft gerade zurück, um Schwung zu holen. */
  private backing = false;
  private wobble = 0;

  act(game: BarrelLogic): BotAction | null {
    this.settle(0.75);
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const me = game.pusher(this.slot);
    if (!me) return null;
    const { barrel } = game;
    const dir = me.side === 0 ? 1 : -1;
    const goal = game.goalOf(me.side);
    this.wobble += (gaussian(rng) * profile.aimNoise * 2 - this.wobble) * 0.4;
    // Rollrichtung, die eher zum gegnerischen Tor zeigt.
    const flip = Math.cos(barrel.angle) * dir >= 0 ? 1 : -1;
    const roll = { x: Math.cos(barrel.angle) * flip, z: -Math.sin(barrel.angle) * flip };
    const wish = Math.atan2(goal.z - barrel.z * 0.6, goal.x - barrel.x);
    const lean = Math.sin(wish - Math.atan2(roll.z, roll.x));
    const spot = this.spot(game, me, lean);
    if (me.pushing && me.drive < 0.12 + 0.35 * profile.judgement) this.backing = true;
    if (me.drive > 0.55 + 0.4 * profile.judgement) this.backing = false;
    const point = (back: number): Point => ({
      x: barrel.x - roll.x * back - roll.z * spot,
      z: barrel.z - roll.z * back + roll.x * spot,
    });
    const behind = (me.x - barrel.x) * roll.x + (me.z - barrel.z) * roll.z;
    const across = -(me.x - barrel.x) * roll.z + (me.z - barrel.z) * roll.x;
    if (behind > -0.4) {
      // Vor dem Fass: außen herum.
      const wide = (across >= 0 ? 1 : -1) * (R.half + 1);
      const at = Math.abs(across) < R.half + 0.6 ? behind : behind - 2;
      const goalPoint = {
        x: barrel.x + roll.x * at - roll.z * wide,
        z: barrel.z + roll.z * at + roll.x * wide,
      };
      return { stick: stickTo(me, goalPoint, profile, rng) };
    }
    if (this.backing) return { stick: stickTo(me, point(R.radius + 1.7), profile, rng, 0.3) };
    this.decisions++;
    return { stick: stickTo(me, point(0.2), profile, rng, 0.05) };
  }

  /** Wo am Fass (−1 … 1 mal halbe Länge) gedrückt wird, damit es sich zum Tor dreht. */
  private spot(game: BarrelLogic, me: Pusher, lean: number): number {
    const crew = game.hands(me.side);
    const ours = me.side === 0 ? 0.5 : -0.5;
    const base = crew.length > 1 ? (crew.indexOf(me.slot) === 0 ? ours : -ours) : 0;
    const steer = Math.max(-1, Math.min(1, -lean * 1.8)) * this.profile.judgement;
    return (
      Math.max(-0.95, Math.min(0.95, base * (1 - Math.abs(steer)) + steer + this.wobble)) * R.half
    );
  }
}

/** „Fass ins Tor“ für die Fairness-Prüfung (`pairHarness`). */
export const BARREL_BOT_ADAPTER = kitBotAdapter(BarrelLogic, BarrelBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Drückt immer genau in der Mitte und holt nie Anlauf. */
export const BARREL_INTRUDERS = [
  kitIntruder<BarrelLogic>('stur', 'Drückt nur in der Mitte', (game, slot, normal) => {
    const me = game.pusher(slot);
    const action = normal.act(game);
    if (!me?.pushing || !action?.stick) return action;
    const [dx, dz] = [game.barrel.x - me.x, game.barrel.z - me.z];
    const far = Math.hypot(dx, dz) || 1;
    return { stick: { x: dx / far, y: dz / far } };
  }),
];
