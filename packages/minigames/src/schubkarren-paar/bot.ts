/**
 * Bot fürs Schubkarren-Paar: Beide schauen auf dasselbe Ziel und bewegen nur ihre Achse. Schwächere
 * meinen öfter einen anderen Ballen als ihre Partnerin oder ihr Partner.
 */
import {
  distance,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { BARROW_RULES as R, BarrowLogic, type Cart } from './logic.ts';

export class BarrowBot extends KitBot<BarrowLogic> {
  /** Eigene Meinung, welcher Ballen der beste ist. */
  private taste = 0;
  private tasteUntil = 0;

  act(game: BarrowLogic): BotAction | null {
    if (!this.looks()) return null;
    const { profile, rng } = this;
    const cart = game.carts[game.sideOf(this.slot)];
    const now = game.clock.time;
    if (now >= this.tasteUntil) {
      this.tasteUntil = now + 1.5 + rng.next();
      this.taste = rng.next() < 1 - profile.judgement ? 1 : 0;
      this.decisions++;
    }
    const goal = around(cart, this.goal(game, cart));
    const reach = (Math.hypot(cart.vx, cart.vz) * profile.reactionMs) / 1000;
    // Schwächere trauen sich weniger Tempo zu.
    const nerve = 0.72 + 0.28 * profile.judgement;
    const push = (gap: number) =>
      Math.max(-nerve, Math.min(nerve, gap / (0.5 + reach * 0.5))) +
      gaussian(rng) * profile.aimNoise * 0.6;
    const stick = { x: push(goal.x - cart.x), y: push(goal.z - cart.z) };
    // Nur die eigene Achse; die andere bleibt in Ruhe.
    const mine = game.steering(cart.side);
    return {
      stick: { x: mine.x === this.slot ? stick.x : 0, y: mine.z === this.slot ? stick.y : 0 },
    };
  }

  private goal(game: BarrowLogic, cart: Cart): Point {
    const stable = R.stables[cart.side];
    const way = distance(cart, stable) / 3.4;
    if (cart.load > 0 && game.clock.remainingS < way + 1.2) return stable;
    const near = [...game.bales].sort((a, b) => cost(a, cart, stable) - cost(b, cart, stable));
    const best = near[Math.min(this.taste, near.length - 1)];
    if (!best || cart.load >= 3) return cart.load >= R.hold || !best ? stable : closer(best, cart);
    return best;
  }
}

const cost = (bale: Point, cart: Cart, stable: Point) =>
  distance(bale, cart) + distance(bale, stable) * 0.12 * cart.load;

/** Mit fast voller Karre nur noch mitnehmen, was am Weg liegt. */
function closer(bale: Point, cart: Cart): Point {
  return distance(bale, cart) < 3 ? bale : R.stables[cart.side];
}

/** Um Baumstümpfe herum: seitlich vorbei, wenn einer genau im Weg steht. */
function around(cart: Cart, goal: Point): Point {
  const far = distance(cart, goal);
  for (const stump of R.stumps) {
    const [dx, dz] = [(goal.x - cart.x) / (far || 1), (goal.z - cart.z) / (far || 1)];
    const along = (stump.x - cart.x) * dx + (stump.z - cart.z) * dz;
    const off = (stump.x - cart.x) * dz - (stump.z - cart.z) * dx;
    const wide = R.stumpR + R.cartR + 0.15;
    if (along < 0 || along > Math.min(far, 2.6) || Math.abs(off) > wide) continue;
    const side = off > 0 ? -1 : 1;
    return { x: stump.x + dz * side * wide * 1.35, z: stump.z - dx * side * wide * 1.35 };
  }
  return goal;
}

/** Schubkarren-Paar für die Fairness-Prüfung (`pairHarness`). */
export const BARROW_BOT_ADAPTER = kitBotAdapter(BarrowLogic, BarrowBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Drückt den Stick immer voll durch. */
export const BARROW_INTRUDERS = [
  kitIntruder<BarrowLogic>('vollgas', 'Immer Vollgas', (game, _slot, normal) => {
    const stick = normal.act(game)?.stick;
    return stick ? { stick: { x: Math.sign(stick.x), y: Math.sign(stick.y) } } : null;
  }),
];
