/**
 * Bot für Blasebalg-Boot: pustet auf der Seite, die ihn zur nächsten Boje dreht, und auf beiden,
 * wenn er richtig liegt. Wie voll er den Balg werden lässt und wie weit er den Schwung mit
 * einrechnet, hängt am Können.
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
} from '@chaos-party/minigame-kit';
import { BOAT_RULES, BUOYS, BoatLogic, type Boat } from './logic.ts';

const R = BOAT_RULES;

export class BoatBot extends KitBot<BoatLogic> {
  private patience = 0.9;

  act(game: BoatLogic): BotAction | null {
    const me = game.boat(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    const error = this.error(game, me) + gaussian(rng) * profile.aimNoise;
    const ready = (side: 'a' | 'b') => game.fill(me, side) >= this.patience;
    const straight = Math.abs(error) < 0.3;
    // Weit daneben: nur drehen. Fast richtig: beide.
    const side = error > 0 ? 'a' : 'b';
    if (straight ? !ready('a') || !ready('b') : !ready(side)) return null;
    this.patience = Math.min(1, 0.55 + profile.judgement * 0.45 + gaussian(rng) * 0.06);
    this.decisions++;
    if (rng.next() < profile.lapse) return { press: [side === 'a' ? 'b' : 'a'] };
    return { press: straight ? ['a', 'b'] : [side] };
  }

  /** Winkel zur Boje, mit dem Schwung der Drehung und (Könner) der übernächsten Boje im Blick. */
  private error(game: BoatLogic, me: Boat): number {
    const { judgement } = this.profile;
    let goal = game.target(me);
    const near = distance(me, goal);
    const after = BUOYS[(me.passed + 1) % BUOYS.length];
    if (after && near < 1.6 + judgement * 1.4) {
      const share = judgement * 0.45;
      goal = { x: goal.x + (after.x - goal.x) * share, z: goal.z + (after.z - goal.z) * share };
    }
    const slide = 0.4 * judgement;
    const way = headingOf(goal.x - me.x - me.vx * slide, goal.z - me.z - me.vz * slide);
    return wrapAngle(way - me.heading - (me.spin / R.twistFade) * judgement * 1.1);
  }
}

export const BOAT_BOT_ADAPTER = kitBotAdapter(BoatLogic, BoatBot, {
  apply: (game, slot, { press }) => {
    for (const side of press ?? []) game.press(slot, side);
  },
});

export const BOAT_INTRUDERS = [
  kitIntruder<BoatLogic>('geradeaus', 'Pustet immer beide', (game, slot) => {
    const me = game.boat(slot);
    return me && game.fill(me, 'a') >= 1 ? { press: ['a', 'b'] } : null;
  }),
];
