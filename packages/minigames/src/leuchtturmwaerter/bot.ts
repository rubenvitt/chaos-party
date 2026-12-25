/**
 * Bot für den Leuchtturmwärter: Enten schwimmen los und halten still, wenn das Licht kommt. Der
 * Wärter sucht die nächste Ente, die sich bewegt, und hält nicht zu lange auf einer stillen.
 */
import {
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { LIGHT_RULES as R, LightLogic, type Duck } from './logic.ts';

export class LightBot extends KitBot<LightLogic> {
  private target: Duck | null = null;
  private bored = 0;
  private stillUntil = 0;
  /** Bemerkt die Ente das Licht, das gerade kommt? */
  private alert: boolean | null = null;

  act(game: LightLogic): BotAction | null {
    if (!this.looks()) return null;
    const duck = game.duck(this.slot);
    return duck ? this.swim(game, duck) : this.watch(game);
  }

  private watch(game: LightLogic): BotAction {
    const { profile, rng } = this;
    const now = game.clock.time;
    const worth = (duck: Duck) => {
      if (game.isSwept(duck)) return -9;
      const moving = Math.hypot(duck.stickX, duck.stickY) > 0.15 ? 1.6 : 0;
      const near = (R.shore - Math.hypot(duck.x, duck.z)) * 0.8;
      return near + moving * profile.awareness - Math.abs(game.off(duck)) * 0.8;
    };
    const stuck =
      this.target?.lit === true && !(Math.hypot(this.target.stickX, this.target.stickY) > 0.15);
    if (!this.target || game.isSwept(this.target) || (stuck && now > this.bored)) {
      const others = game.ducks.filter((duck) => duck !== this.target || game.ducks.length === 1);
      const best = [...others].sort((a, b) => worth(b) - worth(a))[0];
      this.target = rng.next() < profile.judgement ? (best ?? null) : rng.pick(game.ducks);
      this.bored = now + 1.6 - profile.judgement * 1.3 + rng.next() * 0.5;
    } else if (!stuck) this.bored = Math.max(this.bored, now + 0.3);
    const { target } = this;
    if (!target) return { stick: { x: 0, y: 0 } };
    return { stick: stickTo({ x: 0, z: 0 }, target, profile, rng, 0) };
  }

  private swim(game: LightLogic, me: Duck): BotAction {
    const { profile, rng } = this;
    const now = game.clock.time;
    const off = Math.abs(game.off(me));
    const alarm = R.half + 0.13;
    const sneaky = Math.hypot(me.x, me.z) < R.shore - 0.35;
    const near = game.isOn && off < alarm && sneaky;
    if (!near) this.alert = null;
    else this.alert ??= rng.next() < 0.5 + profile.awareness * 0.3;
    if (near && this.alert) {
      this.stillUntil = now + 0.15 + rng.next() * 0.3;
    }
    if (now < this.stillUntil) return { stick: { x: 0, y: 0 } };
    return { stick: stickTo(me, { x: 0, z: 0 }, profile, rng, 0) };
  }
}

/** Leuchtturmwärter für die Fairness-Prüfung (`soloHarness`). */
export const LIGHT_BOT_ADAPTER = kitBotAdapter(LightLogic, LightBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Wärter dreht nur im Kreis / Ente schwimmt stur drauflos. */
export const LIGHT_INTRUDERS = [
  kitIntruder<LightLogic>('stur', 'Dreht nur im Kreis / schwimmt stur drauflos', (game, slot) => {
    const me = game.duck(slot);
    const angle = me ? Math.atan2(-me.z, -me.x) : game.clock.time * 2;
    return { stick: { x: Math.cos(angle), y: Math.sin(angle) } };
  }),
];
