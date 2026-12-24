/**
 * Bot für Melonen-Rodeo: rollt mit Vorhalt auf die nächste (gern schon rissige) Melone zu und gibt
 * kurz davor Schub. Mit eigenen Rissen weicht er schnell Anrollenden aus. Zu Fuß läuft er zum
 * nächsten reifen Beet; kommt unterwegs jemand vorbei, tritt er zu.
 */
import {
  KitBot,
  distance,
  isSafe,
  isStunned,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { RODEO_RULES as R, RodeoLogic, type Rider } from './logic.ts';

export class RodeoBot extends KitBot<RodeoLogic> {
  act(game: RodeoLogic): BotAction | null {
    const me = game.rider(this.slot);
    const now = game.clock.time;
    if (!me || isStunned(me, now) || !this.looks()) return null;
    this.decisions++;
    return me.cracks === null ? this.walk(game, me, now) : this.ride(game, me, now);
  }

  private walk(game: RodeoLogic, me: Rider, now: number): BotAction {
    const ripe = game.patches
      .filter((patch) => now >= patch.ripeAt - 0.6)
      .sort((a, b) => distance(a, me) - distance(b, me))[0];
    const near = game.riders.some(
      (who) => who.cracks !== null && !isSafe(who, now) && distance(who, me) < R.kick.reach,
    );
    const up = ripe !== undefined && now >= ripe.ripeAt && distance(ripe, me) < R.mountReach;
    const press = (near || up) && this.rng.next() > this.profile.lapse;
    const stick = stickTo(me, ripe ?? { x: 0, z: 0 }, this.profile, this.rng, 0.3);
    return press ? { stick, press: ['a'] } : { stick };
  }

  private ride(game: RodeoLogic, me: Rider, now: number): BotAction {
    const { profile, rng } = this;
    const smart = rng.next() < profile.judgement;
    const others = game.riders.filter((who) => who !== me && who.cracks !== null);
    const threat = others.find((who) => {
      const [dx, dz] = [me.x - who.x, me.z - who.z];
      const gap = Math.max(0.1, Math.hypot(dx, dz));
      const closing = ((who.vx - me.vx) * dx + (who.vz - me.vz) * dz) / gap;
      const mine = Math.hypot(me.vx, me.vz);
      return gap < 3.2 && closing > 2.6 && Math.hypot(who.vx, who.vz) > mine + 0.8;
    });
    if (threat && !isSafe(me, now) && rng.next() < profile.awareness) {
      const side = { x: me.x + threat.vz * 0.6, z: me.z - threat.vx * 0.6 };
      return { stick: stickTo(me, side, profile, rng, 0) };
    }
    const worth = (who: Rider) =>
      distance(me, who) + (isSafe(who, now) ? 3 : 0) - (smart ? (who.cracks ?? 0) * 1.5 : 0);
    const prey = others.sort((a, b) => worth(a) - worth(b))[smart ? 0 : others.length - 1];
    if (!prey) return { stick: stickTo(me, { x: 0, z: 0 }, profile, rng, 1) };
    const gap = distance(me, prey);
    const lead = smart ? Math.min(0.6, gap / 7) : 0;
    const to = {
      x: prey.x + (prey.vx - me.vx * 0.5) * lead,
      z: prey.z + (prey.vz - me.vz * 0.5) * lead,
    };
    const stick = stickTo(me, to, profile, rng, 0);
    const boost = smart ? gap < 3 && !isSafe(prey, now) : rng.next() < 0.12;
    return boost && now >= me.actReadyAt ? { stick, press: ['a'] } : { stick };
  }
}

/** Melonen-Rodeo für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const MELONEN_BOT_ADAPTER = kitBotAdapter(RodeoLogic, RodeoBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.act(slot);
  },
});

/** Störer: rollt immer am Rand entlang davon. */
export const MELONEN_INTRUDERS = [
  kitIntruder<RodeoLogic>('fluechter', 'Flüchter (rollt nur davon)', (game, slot) => {
    const me = game.rider(slot);
    if (!me) return null;
    if (me.cracks === null) return { stick: { x: 0, y: 0 }, press: ['a'] };
    const r = Math.max(0.5, Math.hypot(me.x, me.z));
    const inward = r > R.radius - 1.4 ? 0.5 : -0.3;
    return { stick: { x: (me.z - me.x * inward) / r, y: (-me.x - me.z * inward) / r } };
  }),
];
