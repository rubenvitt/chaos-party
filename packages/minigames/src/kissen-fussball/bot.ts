/**
 * Bot für Kissen-Fußball: Wer näher am Kissen ist, geht hin, die andere Person hält das Tor. Gute
 * Bots halten kurz fest, werfen in die freie Ecke und lassen los, bevor die Federn ausgehen.
 */
import {
  distance,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  otherSide,
  stickOnto,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { PILLOW_RULES as R, PillowLogic, type Kicker } from './logic.ts';

export class PillowBot extends KitBot<PillowLogic> {
  private throwAt = 0;
  private hugging = false;

  act(game: PillowLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.kicker(this.slot);
    if (!me) return null;
    const { pillow } = game;
    const now = game.clock.time;
    if (pillow.keeper === this.slot) {
      if (!this.hugging) {
        this.hugging = true;
        const spare = (pillow.feathers / R.holdLoss) * (0.75 + (1 - profile.judgement) * 0.35);
        this.throwAt = now + Math.min(spare, 0.3 + rng.next() * (0.5 + (1 - profile.judgement)));
      }
      if (now < this.throwAt) return this.looks() ? { stick: this.shotStick(game, me, 0.1) } : null;
      this.hugging = false;
      this.decisions++;
      return { stick: this.shotStick(game, me, 1), release: ['a'] };
    }
    this.hugging = false;
    if (!this.looks()) return null;
    const near = distance(me, pillow) < game.bySize(me.side, R.reach) * 0.92;
    const dir = me.side === 0 ? 1 : -1;
    const home = game.inBox(me, me.side);
    const danger = home || pillow.x * dir < me.x * dir - 0.4;
    if (near && now > me.kickAt + R.coolS && !game.resting) {
      // Im Torraum festhalten; sonst nur schießen, wenn es nach vorn geht.
      if (home || !danger || rng.next() < 0.25) {
        if (rng.next() < 1 - profile.lapse * 3) {
          this.decisions++;
          return {
            stick: this.shotStick(game, me, 1),
            ...(home ? { hold: ['a'] } : { press: ['a'] }),
          };
        }
      }
    }
    return { stick: stickOnto(me, this.goal(game, me), profile, rng, R.walk[2]) };
  }

  private goal(game: PillowLogic, me: Kicker): Point {
    const { pillow } = game;
    const dir = me.side === 0 ? 1 : -1;
    const own = game.goalOf(me.side);
    const mate = game.kickers.find((who) => who.side === me.side && who !== me);
    const helps = mate !== undefined && game.awake(mate.slot);
    const ahead = 0.25 * this.profile.awareness;
    const at = { x: pillow.x + pillow.vx * ahead, z: pillow.z + pillow.vz * ahead };
    const cost = (who: Kicker) => distance(who, at) + (who.x * dir > at.x * dir ? 2 : 0);
    const goes =
      !helps || !mate || cost(me) < cost(mate) || (cost(me) === cost(mate) && me.slot < mate.slot);
    if (!goes || game.pillow.keeper !== null) {
      // Zwischen Kissen und Tor stehen, nah genug am Torraum.
      const back = goes ? 0.45 : 0.22;
      return { x: own.x + (at.x - own.x) * back + dir * 0.4, z: at.z * (0.35 + back * 0.5) };
    }
    // Von hinten kommen, damit der Schuss nach vorn geht.
    const past = me.x * dir > at.x * dir - 0.3;
    if (past) return { x: at.x - dir * 1.4, z: at.z + (me.z >= at.z ? 1.1 : -1.1) };
    return { x: at.x - dir * 0.6, z: at.z };
  }

  /** Richtung zur freien Ecke im Tor gegenüber. */
  private shotStick(game: PillowLogic, me: Kicker, strength: number): { x: number; y: number } {
    const { profile, rng } = this;
    const goal = game.goalOf(otherSide(me.side));
    const rivals = game.kickers.filter((who) => who.side !== me.side);
    const corners = [-0.9, 0, 0.9].map((z) => ({ x: goal.x, z }));
    const open = (corner: Point) => Math.min(...rivals.map((who) => distance(who, corner)));
    const best = [...corners].sort((a, b) => open(b) - open(a))[0] ?? goal;
    const aim = rng.next() < profile.judgement ? best : { x: goal.x, z: gaussian(rng) * 1.5 };
    const { x, y } = stickTo(game.pillow, aim, profile, rng);
    return { x: x * strength, y: y * strength };
  }
}

/** Kissen-Fußball für die Fairness-Prüfung (`pairHarness`). */
export const PILLOW_BOT_ADAPTER = kitBotAdapter(PillowLogic, PillowBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a') || action.hold?.includes('a')) game.press(slot);
    if (action.release?.includes('a') || action.press?.includes('a')) game.release(slot);
  },
});

/** Bleibt im eigenen Tor stehen. */
export const PILLOW_INTRUDERS = [
  kitIntruder<PillowLogic>('mauer', 'Bleibt im Tor stehen', (game, slot, normal) => {
    const me = game.kicker(slot);
    const action = normal.act(game);
    if (!me || !action?.stick || game.pillow.keeper === slot) return action;
    const z = Math.max(-1.2, Math.min(1.2, game.pillow.z));
    const [dx, dz] = [game.goalOf(me.side).x * 0.85 - me.x, z - me.z];
    const far = Math.max(1, Math.hypot(dx, dz));
    return { ...action, stick: { x: dx / far, y: dz / far } };
  }),
];
