/**
 * Bot für Kettenkarussell: sucht den nächsten Ring, den er in der Höhe noch erreicht, schwingt sich
 * dorthin und greift mit dem Zeitfehler seines Profils. Hängt ein anderer knapp vor ihm, lässt er
 * Platz.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  pressTime,
  wrapAngle,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RIDE_RULES, RideLogic, type Ring, type Seat } from './logic.ts';

const R = RIDE_RULES;

export class RideBot extends KitBot<RideLogic> {
  private ring: Ring | null = null;
  private error = 0;
  private stick = { x: 0, y: 0 };

  act(game: RideLogic): BotAction | null {
    const me = game.seat(this.slot);
    if (!me || game.tangled(me)) return null;
    const { profile, rng } = this;
    const { ring } = this;
    if (ring) {
      const left = game.timeTo(me, ring);
      if (!game.hangs(ring) || left < -0.4 || left > 4) this.ring = null;
      else if (left + this.error <= 0) {
        this.ring = null;
        const near = Math.abs(ring.reach - me.reach) < R.ring.reach;
        if (near && rng.next() > profile.lapse) {
          this.decisions++;
          return { press: ['a'] };
        }
      }
    }
    if (!this.looks()) return null;
    if (!this.ring) {
      this.ring = this.next(game, me);
      this.error = -pressTime(0, profile, rng);
    }
    const goal = this.ring?.reach ?? R.reach.rest;
    // Vorausschauen, wohin der Sitz gerade schwingt.
    const ahead = me.reach + me.reachSpeed * 0.28;
    const hold = ((goal - R.reach.rest) * R.settle) / R.swing;
    const y = hold + (goal - ahead) * 1.4 + gaussian(rng) * profile.aimNoise;
    this.stick = { x: this.evade(game, me), y: Math.max(-1, Math.min(1, y)) };
    return { stick: this.stick };
  }

  private next(game: RideLogic, me: Seat): Ring | null {
    const clever = this.rng.next() < this.profile.judgement;
    let [best, bestCost]: [Ring | null, number] = [null, Infinity];
    for (const ring of game.rings) {
      const left = game.timeTo(me, ring);
      if (!game.hangs(ring) || left < 0.25) continue;
      const swing = Math.abs(ring.reach - me.reach) * 0.42;
      const late = clever && swing > left ? 3 : 0;
      const cost = left + late - (clever && ring.golden ? 1.2 : 0);
      if (cost < bestCost) [best, bestCost] = [ring, cost];
    }
    return best;
  }

  /** Ausweichen, bevor sich die Ketten verheddern. */
  private evade(game: RideLogic, me: Seat): number {
    const { profile, rng } = this;
    if (rng.next() > profile.awareness) return 0;
    const angle = game.angleOf(me);
    for (const other of game.seats) {
      if (other === me || Math.abs(other.reach - me.reach) > R.tangle.reach * 1.6) continue;
      const gap = wrapAngle(game.angleOf(other) - angle);
      if (Math.abs(gap) < R.tangle.angle * 2.2) return gap > 0 ? -0.8 : 0.8;
    }
    return 0;
  }
}

export const RIDE_BOT_ADAPTER = kitBotAdapter(RideLogic, RideBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (press?.includes('a')) game.press(slot);
  },
});

export const RIDE_INTRUDERS = [
  kitIntruder<RideLogic>('aussen', 'Hängt immer ganz außen', (game, _slot, normal) => {
    const action = normal.act(game);
    return { ...action, stick: { x: 0, y: 1 } };
  }),
];
