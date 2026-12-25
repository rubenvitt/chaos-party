/**
 * Bot fürs Melonen-Volley: Wer näher am Schatten steht, läuft hin und schlägt die Melone in die
 * Lücke. Gute Bots zählen mit und schlagen hart, wenn sie dadurch bei den anderen platzt.
 */
import {
  distance,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  stickOnto,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { VOLLEY_RULES as R, VolleyLogic, type Hitter } from './logic.ts';

export class VolleyBot extends KitBot<VolleyLogic> {
  private seen = -1;
  private noticeAt = 0;
  private hitIn = 0.2;
  private error: Point = { x: 0, z: 0 };

  act(game: VolleyLogic): BotAction | null {
    const me = game.hitter(this.slot);
    if (!me) return null;
    const { profile, rng } = this;
    const { melon } = game;
    const now = game.clock.time;
    if (melon.at !== this.seen) {
      this.seen = melon.at;
      this.noticeAt = now + (profile.reactionMs / 1000) * (0.7 + rng.next() * 0.6);
      const off = () => gaussian(rng) * profile.aimNoise * 1.7;
      this.error = { x: off(), z: off() };
      const left = melon.firm - melon.hits;
      // Weich schlagen kostet eins, hart zwei: So, dass die anderen sie matschig bekommen.
      const counts = rng.next() < profile.judgement;
      const hard = counts ? left % 2 === 0 && left <= 4 : rng.next() < 0.3;
      const slack = (gaussian(rng) * profile.timingSdMs) / 1000;
      this.hitIn = Math.max(0.03, (hard ? 0.47 : 0.17) + slack);
      if (rng.next() < profile.lapse * 0.6) this.hitIn = -1;
    }
    const mine = melon.side === me.side && this.isMine(game, me) && !game.resting;
    if (mine && now >= this.noticeAt && game.landsIn <= this.hitIn) {
      this.hitIn = -1;
      this.decisions++;
      return { stick: this.aim(game, me), press: ['a'] };
    }
    if (!this.looks()) return null;
    const goal = mine && now >= this.noticeAt ? melon.to : this.home(game, me);
    const spot = mine ? { x: goal.x + this.error.x, z: goal.z + this.error.z } : goal;
    return { stick: stickOnto(me, spot, profile, rng, game.bySize(me.side, R.speed)) };
  }

  private isMine(game: VolleyLogic, me: Hitter): boolean {
    const mate = game.hitters.find((other) => other.side === me.side && other !== me);
    if (!mate || !game.awake(mate.slot)) return true;
    const [ours, theirs] = [distance(me, game.melon.to), distance(mate, game.melon.to)];
    return ours < theirs || (ours === theirs && me.slot < mate.slot);
  }

  private home(game: VolleyLogic, me: Hitter): Point {
    const crew = game.crews[me.side].filter((slot) => slot === me.slot || game.awake(slot));
    const z = crew.length > 1 ? (crew.indexOf(me.slot) === 0 ? 1.5 : -1.5) : 0;
    return { x: me.side === 0 ? -3.5 : 3.5, z };
  }

  /** Dorthin, wo drüben am meisten Platz ist. */
  private aim(game: VolleyLogic, me: Hitter): { x: number; y: number } {
    const { profile, rng } = this;
    const forward = me.side === 0 ? 1 : -1;
    const rivals = game.hitters.filter((who) => who.side !== me.side);
    const spots = [-0.9, 0, 0.9].flatMap((y) => [-0.3, 0.6].map((deep) => ({ deep, y })));
    const free = ({ deep, y }: { deep: number; y: number }) =>
      Math.min(
        ...rivals.map((who) => distance(who, { x: forward * (3.6 + deep * 2.1), z: y * 2.7 })),
      );
    const best = [...spots].sort((a, b) => free(b) - free(a))[0] ?? { deep: 0, y: 0 };
    const pick = rng.next() < profile.judgement ? best : { deep: 0.2, y: rng.next() * 1.6 - 0.8 };
    return { x: pick.deep * forward, y: pick.y };
  }
}

/** Melonen-Volley für die Fairness-Prüfung (`pairHarness`). */
export const VOLLEY_BOT_ADAPTER = kitBotAdapter(VolleyLogic, VolleyBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
    if (action.press?.includes('a')) game.press(slot);
  },
});

/** Schlägt so früh wie möglich, also immer hart. */
export const VOLLEY_INTRUDERS = [
  kitIntruder<VolleyLogic>('hart', 'Schlägt immer hart', (game, slot, normal) => {
    const me = game.hitter(slot);
    const action = normal.act(game);
    if (me?.side !== game.melon.side || game.landsIn > R.hitS - 0.03) return action;
    return distance(me, game.melon.to) < 1.2 ? { ...action, press: ['a'] } : action;
  }),
];
