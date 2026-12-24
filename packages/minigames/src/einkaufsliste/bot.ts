/**
 * Bot für Einkaufsliste: liest den Zettel, läuft die gemerkten Kisten der Reihe nach ab und bezahlt.
 * Untergeschobene Ware schiebt er weiter oder legt sie zurück, wenn er sie bemerkt.
 */
import {
  distance,
  gaussian,
  KitBot,
  kitBotAdapter,
  kitIntruder,
  recallChance,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { CRATES, GOODS, LADEN_RULES as R, LadenLogic, TILL, type Shopper } from './logic.ts';

const STILL = { x: 0, y: 0 };

export class LadenBot extends KitBot<LadenLogic> {
  private trip = 0;
  /** Was er noch holen will. */
  private wanted: number[] = [];
  private goal: number | null = null;
  private size = 0;
  private startAt = 0;

  act(game: LadenLogic): BotAction | null {
    const me = game.shopper(this.slot);
    const now = game.clock.time;
    if (!me || !this.looks() || now < me.busyUntil) return null;
    if (this.trip !== me.trips) this.read(me, now);
    if (now < this.startAt) return { stick: STILL };
    const press = this.sort(game, me, now);
    if (press) return press;
    if (this.goal === null && this.wanted.length > 0) {
      const [first] = [...this.wanted].sort((a, b) => this.way(me, a) - this.way(me, b));
      this.goal = first ?? null;
      this.decisions++;
    }
    const crate = this.goal === null ? null : (CRATES[this.goal] ?? null);
    if (crate) {
      if (distance(me, crate) < R.reach - 0.15) return { press: ['a'], stick: STILL };
      return { stick: stickTo(me, crate, this.profile, this.rng, 0.1) };
    }
    if (game.atTill(me)) return { press: ['a'], stick: STILL };
    return { stick: stickTo(me, TILL, this.profile, this.rng, 0.1) };
  }

  private read(me: Shopper, now: number): void {
    const { profile, rng } = this;
    this.trip = me.trips;
    this.goal = null;
    this.size = 0;
    const chance = recallChance(profile, me.list.length + 0.5);
    this.wanted = me.list.flatMap((kind) => {
      if (rng.next() < chance) return [kind];
      // Vergessen: mal lässt er es weg, mal nimmt er irgendetwas mit.
      return rng.next() < 0.4 ? [Math.floor(rng.next() * GOODS)] : [];
    });
    // Er liest erst, dann läuft er los; Neulinge brauchen länger.
    const wait = 0.3 + (profile.reactionMs / 1000) * (0.6 + me.list.length * 0.25);
    this.startAt = now + wait + Math.abs(gaussian(rng)) * 0.2;
  }

  /** Neues im Korb abhaken, Fremdes loswerden, andere ärgern. */
  private sort(game: LadenLogic, me: Shopper, now: number): BotAction | null {
    const { profile, rng } = this;
    if (me.basket.length > this.size) {
      const kind = me.basket.at(-1);
      const n = this.wanted.indexOf(kind ?? -1);
      this.size = me.basket.length;
      if (n >= 0) {
        this.wanted.splice(n, 1);
        if (this.goal === kind) this.goal = null;
      } else if (now >= me.smuggleAt && rng.next() < profile.awareness) {
        this.size--;
        return { press: ['b'] };
      }
    }
    const victim = me.basket.length > 0 && now >= me.smuggleAt ? game.victimOf(me) : undefined;
    const kind = me.basket.at(-1);
    if (!victim || kind === undefined || victim.list.includes(kind)) return null;
    const wish = 0.03 + (profile.mischief ?? 0) * 0.15;
    if (rng.next() > wish) return null;
    this.size--;
    if (me.list.includes(kind)) this.wanted.push(kind);
    return { press: ['b'] };
  }

  private way(from: Point, kind: number): number {
    return distance(from, CRATES[kind] ?? from);
  }
}

/** Einkaufsliste für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const LISTE_BOT_ADAPTER = kitBotAdapter(LadenLogic, LadenBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.setStick(slot, stick.x, stick.y);
    if (press?.includes('a')) game.grab(slot);
    if (press?.includes('b')) game.smuggle(slot);
  },
});

export const LISTE_INTRUDERS = [
  kitIntruder<LadenLogic>('raffer', 'Rafft alles aus einer Kiste und zahlt', (game, slot) => {
    const me = game.shopper(slot);
    if (!me) return null;
    const to = me.basket.length < 3 ? (CRATES[5] ?? TILL) : TILL;
    const gap = distance(me, to);
    if (gap < R.reach - 0.1) return { press: ['a'] };
    return { stick: { x: (to.x - me.x) / gap, y: (to.z - me.z) / gap } };
  }),
];
