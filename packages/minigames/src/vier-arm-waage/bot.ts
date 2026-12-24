/**
 * Bot für die Vier-Arm-Waage: holt das lohnendste Gewicht, legt es in die eigene Schale, solange
 * sie nicht überläuft, und schiebt der führenden Schale sonst gern ein Gewicht zu viel unter.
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
import { WAAGE_RULES as R, WaageLogic, type Carrier, type Pan } from './logic.ts';

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export class WaageBot extends KitBot<WaageLogic> {
  private target: Pan | null = null;
  private forLoad = -1;
  private waits = false;

  act(game: WaageLogic): BotAction | null {
    const me = game.carrier(this.slot);
    if (!me || !this.looks()) return null;
    this.decisions++;
    if (!me.carries) {
      const load = this.load(game, me);
      return { stick: load ? this.steer(me, load) : { x: 0, y: 0 } };
    }
    if (this.forLoad !== me.carries.id || !this.target) {
      this.forLoad = me.carries.id;
      this.target = this.choose(game, me.carries.kg);
    } else if (this.rng.next() < this.profile.judgement * 0.3) {
      this.target = this.choose(game, me.carries.kg);
    }
    const { target } = this;
    if (!target) return null;
    const near = game.nearPan(me) === target && far(me, target) < R.reach - 0.2;
    if (!near) return { stick: this.steer(me, target) };
    if (this.waits && target.owner === this.slot) this.target = this.choose(game, me.carries.kg);
    if (this.waits && this.target === target && target.owner === this.slot) {
      return { stick: { x: 0, y: 0 } };
    }
    return { stick: { x: 0, y: 0 }, press: ['a'] };
  }

  /** Um die Säule herum. */
  private steer(me: Carrier, goal: Point) {
    const [dx, dz] = [goal.x - me.x, goal.z - me.z];
    const length = Math.hypot(dx, dz) || 1e-6;
    const along = -(me.x * dx + me.z * dz) / length;
    const side = (me.x * dz - me.z * dx) / length;
    if (along > 0 && along < length && Math.abs(side) < R.post + R.body) {
      const turn = side >= 0 ? 1 : -1;
      const need = R.post + R.body + 0.5;
      const way = { x: (dz / length) * turn * need, z: (-dx / length) * turn * need };
      return stickTo(me, way, this.profile, this.rng);
    }
    return stickTo(me, goal, this.profile, this.rng);
  }

  private load(game: WaageLogic, me: Carrier): Point | null {
    const { profile, rng } = this;
    const home = game.ownPan(this.slot) ?? me;
    const rated = game.loads
      .map((load) => {
        const rival = game.carriers.some(
          (who) => who !== me && !who.carries && far(who, load) < far(me, load),
        );
        const cost = far(me, load) + far(load, home) * 0.5 - load.kg * 2.2 * profile.judgement;
        return {
          load,
          cost: cost + (rival ? 2.5 * profile.judgement : 0) + gaussian(rng) * profile.aimNoise * 9,
        };
      })
      .sort((a, b) => a.cost - b.cost);
    return rated[0]?.load ?? null;
  }

  private choose(game: WaageLogic, kg: number): Pan | null {
    const { profile, rng } = this;
    const own = game.ownPan(this.slot) ?? null;
    if (!own) return null;
    const leader = game.lowest;
    // Was sieht er kommen? Grobe Schätzung statt genauer Rechnung.
    const guess = () => gaussian(rng) * (1 - profile.judgement) * 2.5;
    const mine = game.tilt(own, kg) + guess();
    if (leader && leader !== own && leader.owner !== null) {
      const tipping = game.tilt(leader, kg) + guess() > R.limit;
      if (tipping && rng.next() < profile.judgement) return leader;
    }
    // Passt es nicht mehr, wartet er mit dem Gewicht an der eigenen Schale.
    this.waits = mine > R.limit - 0.5;
    return own;
  }
}

/** Vier-Arm-Waage für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const WAAGE_BOT_ADAPTER = kitBotAdapter(WaageLogic, WaageBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
    if (press?.includes('a')) game.put(slot);
  },
});

/** Trägt jedes Gewicht zur genannten Schale. */
const hauler = (
  id: string,
  label: string,
  pick: (game: WaageLogic, slot: Slot) => Pan | undefined,
) =>
  kitIntruder<WaageLogic>(id, label, (game, slot, normal) => {
    const me = game.carrier(slot);
    const pan = pick(game, slot);
    if (!me?.carries || !pan) return normal.act(game);
    if (far(me, pan) < R.reach - 0.2) return { press: ['a'] };
    return { stick: stickTo(me, pan, { ...normal.profile, aimNoise: 0 }, QUIET) };
  });

const QUIET = {
  next: () => 0.5,
  int: (min: number) => min,
  pick: <T>([first]: readonly T[]) => first as T,
};
type Slot = Carrier['slot'];

export const WAAGE_INTRUDERS = [
  hauler('nimmersatt', 'Legt alles in die eigene Schale', (game, slot) => game.ownPan(slot)),
  hauler('saboteur', 'Legt alles in fremde Schalen', (game, slot) => {
    const own = game.ownPan(slot);
    return game.lowest && game.lowest !== own
      ? game.lowest
      : game.pans.find((pan) => pan !== own && pan.owner !== null);
  }),
];
