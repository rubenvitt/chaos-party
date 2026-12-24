/**
 * Bot für Knopfkante: sucht eine freie Bahn, rechnet aus, wie viel Kraft bis knapp vor die Kante
 * reicht, und lässt im richtigen Moment los. Liegt ein guter fremder Knopf weit hinten, zielt er
 * auch mal darauf.
 */
import {
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  type BotAction,
} from '@chaos-party/minigame-kit';
import { KNOPF_RULES as R, KnopfLogic, type Flicker } from './logic.ts';

export class KnopfBot extends KitBot<KnopfLogic> {
  /** Wann er loslässt, solange er ausholt. */
  private releaseAt = 0;
  private waitUntil = 0;

  act(game: KnopfLogic): BotAction | null {
    const { profile, rng } = this;
    const me = game.flicker(this.slot);
    const now = game.clock.time;
    if (!me) return null;
    if (me.chargeAt !== null) return now >= this.releaseAt ? { release: ['a'] } : null;
    if (!game.mayFlick(me) || now < this.waitUntil) return null;
    const hurry = R.lastFlickS - game.roundTime < me.left * 2.2;
    const attack = this.target(game, me);
    if (!hurry && !attack && this.blocked(game, me) && rng.next() < profile.judgement) return null;
    this.decisions++;
    const sloppy = rng.next() >= profile.judgement;
    const reach = attack ? 9 : sloppy ? 2.5 + rng.next() * 7 : R.startZ - R.back - 0.65;
    const speed = Math.sqrt(2 * R.friction * reach);
    const [min, max] = R.power;
    const load = Math.max(0.03, Math.min(1, (speed - min) / (max - min)));
    const wobble = (gaussian(rng) * profile.timingSdMs * 1.2) / 1000;
    this.releaseAt = now + load * R.chargeS + wobble;
    this.waitUntil = this.releaseAt + R.reloadS + (profile.reactionMs / 1000) * rng.next() * 2;
    return { hold: ['a'] };
  }

  private blocked(game: KnopfLogic, me: Flicker): boolean {
    return game.buttons.some(({ x, fellAt }) => fellAt === null && Math.abs(x - me.x) < 0.8);
  }

  /** Ein fremder Knopf genau in der Bahn, der viel zählt. */
  private target(game: KnopfLogic, me: Flicker): boolean {
    const { profile, rng } = this;
    const lane = game.buttons.filter(
      ({ x, fellAt }) => fellAt === null && Math.abs(x - me.x) < 0.25,
    );
    const first = lane.sort((a, b) => b.z - a.z)[0];
    if (!first || first.slot === this.slot || game.worth(first) < 3) return false;
    return rng.next() < 0.02 + (profile.mischief ?? 0) * 0.1;
  }
}

/** Knopfkante für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KNOPF_BOT_ADAPTER = kitBotAdapter(KnopfLogic, KnopfBot, {
  scores: (game) => game.flickers.map(({ slot }) => game.live(slot)),
  apply: (game, slot, { press, hold, release }) => {
    if (press?.includes('a') || hold?.includes('a')) game.press(slot);
    if (press?.includes('a') || release?.includes('a')) game.release(slot);
  },
});

/** Schnipst sofort und immer mit derselben Kraft. */
const same = (id: string, label: string, power: number) =>
  kitIntruder<KnopfLogic>(id, label, (game, slot) => {
    const me = game.flicker(slot);
    if (!me) return null;
    if (me.chargeAt === null) return game.mayFlick(me) ? { hold: ['a'] } : null;
    return game.charge(me) >= power ? { release: ['a'] } : null;
  });

export const KNOPF_INTRUDERS = [
  same('vollekraft', 'Schnipst immer mit voller Kraft', 0.97),
  same('halbekraft', 'Schnipst immer mit halber Kraft', 0.5),
];
