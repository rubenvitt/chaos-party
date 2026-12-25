/**
 * Bot für Schubkarre: sammelt, bis ihm die Fuhre groß genug ist, und lenkt umso weiter im Bogen, je
 * voller die Karre. Wer schlecht urteilt, fährt zu früh heim oder reißt beladen das Rad herum.
 */
import {
  KitBot,
  distance,
  gaussian,
  headingOf,
  kitBotAdapter,
  kitIntruder,
  wrapAngle,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { BarrowLogic, KARREN_RULES, type Barrow } from './logic.ts';

const R = KARREN_RULES;
const MARKET: Point = { x: 0, z: 0 };

export class BarrowBot extends KitBot<BarrowLogic> {
  private want = 3;

  act(game: BarrowLogic): BotAction | null {
    const me = game.barrow(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    if (me.load === 0) {
      this.want = Math.max(
        1,
        Math.min(R.capacity, Math.round(profile.judgement * 4 + gaussian(rng) * 0.7)),
      );
    }
    const home = Math.hypot(me.x, me.z) / 2.6 + 1;
    const full = me.load >= this.want || (me.load > 0 && !game.clock.fitsBeforeEnd(home));
    const goal = full ? MARKET : (this.nearest(game, me) ?? MARKET);
    const wish = headingOf(goal.x - me.x, goal.z - me.z) + gaussian(rng) * profile.aimNoise;
    const error = wrapAngle(wish - me.heading);
    // Mit viel Last nur sanft einschlagen, das Gefühl dafür streut.
    const safe = 1.1 / (R.lean.empty + me.load * R.lean.per) / 1.35;
    const care = 1 + gaussian(rng) * (0.1 + (1 - profile.awareness) * 0.5);
    const limit = Math.max(0.15, safe * care * (R.drive.turn / 4));
    const turn = me.load < 2 ? error : Math.max(-limit, Math.min(limit, error));
    const way = me.heading + turn;
    if (Math.abs(error) > 1.4) this.decisions++;
    return { stick: { x: Math.sin(way), y: Math.cos(way) } };
  }

  /** Der Kürbis, der am wenigsten Umweg und Lenken kostet. */
  private nearest(game: BarrowLogic, me: Barrow): Point | null {
    const clever = this.rng.next() < this.profile.judgement;
    let best: Point | null = null;
    let bestCost = Infinity;
    for (const pumpkin of game.pumpkins) {
      const off = Math.abs(wrapAngle(headingOf(pumpkin.x - me.x, pumpkin.z - me.z) - me.heading));
      const cost = distance(me, pumpkin) + (clever ? off * (0.2 + me.load * 0.5) : 0);
      if (cost < bestCost) [best, bestCost] = [pumpkin, cost];
    }
    return best;
  }
}

export const BARROW_BOT_ADAPTER = kitBotAdapter(BarrowLogic, BarrowBot, {
  apply: (game, slot, { stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
  },
});

export const BARROW_INTRUDERS = [
  kitIntruder<BarrowLogic>('einzeln', 'Bringt jeden Kürbis einzeln', (game, slot, normal) => {
    const me = game.barrow(slot);
    if (!me || me.load === 0) return normal.act(game);
    const gap = Math.hypot(me.x, me.z) || 1;
    return { stick: { x: -me.x / gap, y: -me.z / gap } };
  }),
];
