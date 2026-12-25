/**
 * Bot für Spielzeug-Waschstraße: reibt über dem dreckigsten Fleck in der Nähe hin und her und
 * schickt das Auto hinaus, wenn es ihm sauber genug ist. Den Hund bemerken Könner fast immer,
 * Neulinge oft zu spät.
 */
import {
  KitBot,
  gaussian,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { SPOTS, WASCH_RULES as R, WaschLogic, type Bay } from './logic.ts';

export class WaschBot extends KitBot<WaschLogic> {
  private dog = -1;
  private coverAt = Infinity;
  private spot = 0;
  private phase = 0;
  private enough = 1;
  private cars = -1;
  private off = { x: 0, z: 0 };

  act(game: WaschLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.bay(this.slot);
    if (!me) return null;
    const now = game.clock.time;
    if (game.shakeAt !== this.dog) {
      this.dog = game.shakeAt;
      const sees = rng.next() < profile.awareness;
      const late = (reactionSample(rng, profile.reactionMs, 0.4) / 1000) * 2.2;
      this.coverAt = sees ? game.shakeAt - R.warnS + late + rng.next() * 0.4 : Infinity;
      if (me.covered) return { release: ['a'] };
    }
    if (!me.covered && now >= this.coverAt && now < game.shakeAt + R.shakeS) {
      this.decisions++;
      return { hold: ['a'] };
    }
    if (me.covered) return null;
    if (me.cars !== this.cars) {
      this.cars = me.cars;
      this.enough = rng.next() < profile.judgement ? 1 : 0.8 + rng.next() * 0.2;
    }
    const share = game.share(me);
    const last = !game.clock.fitsBeforeEnd(0.35);
    if (this.looks()) {
      if ((share >= this.enough || last) && now >= me.readyAt) {
        this.decisions++;
        return { press: ['b'] };
      }
      this.spot = this.dirtiest(me);
      const miss = profile.aimNoise * 0.9;
      this.off = { x: gaussian(rng) * miss, z: gaussian(rng) * miss };
    }
    const at = SPOTS[this.spot] ?? { x: 0, z: 0 };
    this.phase += (4.6 - profile.reactionMs / 400) / 60;
    const swing = Math.sin(this.phase * Math.PI * 2) * 0.42;
    const x = (at.x + this.off.x + swing * 0.5) / R.halfX;
    const y = (at.z + this.off.z + swing) / R.halfZ;
    return { stick: { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) } };
  }

  private dirtiest(me: Bay): number {
    const { profile, rng } = this;
    let best = 0;
    let top = -Infinity;
    for (const [n, spot] of SPOTS.entries()) {
      const mud = me.dirt[n] ?? 0;
      if (mud <= 0) continue;
      const near = Math.hypot(spot.x - me.x, spot.z - me.z) * 0.6;
      const value = mud - near + rng.next() * (1 - profile.judgement);
      if (value <= top) continue;
      top = value;
      best = n;
    }
    return best;
  }
}

export const WASCH_BOT_ADAPTER = kitBotAdapter(WaschLogic, WaschBot, {
  apply: (game, slot, { hold, press, release, stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (hold?.includes('a')) game.cover(slot, true);
    if (release?.includes('a')) game.cover(slot, false);
    if (press?.includes('b')) game.send(slot);
  },
});

export const WASCH_INTRUDERS = [
  kitIntruder<WaschLogic>('planlos', 'Hält nie die Plane', (game, _slot, normal) => {
    const action = normal.act(game);
    return action?.hold ? null : action;
  }),
  kitIntruder<WaschLogic>('schlampig', 'Schickt halb sauber raus', (game, slot, normal) => {
    const me = game.bay(slot);
    if (!me || me.covered || game.share(me) < 0.6) return normal.act(game);
    return { press: ['b'] };
  }),
];
