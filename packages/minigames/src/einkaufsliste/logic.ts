/**
 * Logik von Einkaufsliste (rein, MG-093): Jeder hat einen eigenen Zettel und geht in seinem Tempo.
 * An der Kasse zählt jedes richtige Teil, jedes falsche zieht ab. Nach dem Bezahlen kommt der
 * nächste Zettel, der ein Teil länger ist.
 */
import {
  createWalker,
  distance,
  drawSome,
  MatchRules,
  nearestWithin,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GOODS = 8;

export const LADEN_RULES = {
  halfX: 6.8,
  halfZ: 3.3,
  speed: 5.6,
  reach: 1.25,
  tillReach: 1.7,
  /** Zettellänge: erster Einkauf, dann je Einkauf eines mehr bis `longest`. */
  first: 3,
  longest: 6,
  capacity: 7,
  /** Der Zettel ist so lange zu sehen, plus etwas je Teil. */
  showS: 1.4,
  showEachS: 0.35,
  takeS: 0.28,
  /** Nach geschmuggelter Ware ist ein Korb so lange zu. */
  safeS: 3,
  smuggleWaitS: 1.2,
  bonus: 2,
} as const;
const R = LADEN_RULES;

/** Kisten: vier hinten, vier vorn. Nummer = Ware. */
export const CRATES: readonly Point[] = Array.from({ length: GOODS }, (_, kind) => {
  return { x: ((kind % 4) - 1.5) * 3.6, z: kind < 4 ? 3.9 : -3.9 };
});
export const TILL: Point = { x: 0, z: 0 };

const FLOOR: Bounds = { kind: 'rect', halfX: R.halfX, halfZ: R.halfZ };
const WALK = { speed: R.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: 0.42, knockback: 0, stunS: 0 };

export interface Shopper extends WalkerState {
  readonly slot: Slot;
  list: number[];
  basket: number[];
  /** Bis dahin liegt der Zettel offen. */
  readUntil: number;
  trips: number;
  busyUntil: number;
  smuggleAt: number;
  safeUntil: number;
}

/** Was der Korb gerade wert wäre. */
export interface Bill {
  readonly right: number;
  readonly wrong: number;
  readonly complete: boolean;
}

export type LadenEvent =
  | { readonly type: 'list'; readonly who: Shopper }
  | { readonly type: 'take'; readonly who: Shopper; readonly kind: number }
  | { readonly type: 'smuggle'; readonly who: Shopper; readonly victim: Shopper }
  | { readonly type: 'drop' | 'miss'; readonly who: Shopper }
  | { readonly type: 'pay'; readonly who: Shopper; readonly bill: Bill; readonly gain: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'glatt', min: 2, text: (name, n) => `${name} kauft ${n}× fehlerfrei ein.` },
  {
    kind: 'top',
    stat: 'schmuggel',
    min: 2,
    text: (name, n) => `${name} schmuggelt ${n} Teile in fremde Körbe.`,
  },
  {
    kind: 'top',
    stat: 'falsch',
    min: 3,
    text: (name, n) => `${name} kauft ${n} Teile, die niemand wollte.`,
  },
];

export class LadenLogic extends MatchRules<'glatt' | 'schmuggel' | 'falsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly shoppers: Shopper[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.shoppers = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 2.8;
      return {
        ...{ slot, ...createWalker(x, -2.1), list: [], basket: [], readUntil: 0, trips: 0 },
        ...{ busyUntil: 0, smuggleAt: 0, safeUntil: 0 },
      };
    });
    for (const who of this.shoppers) this.hand(who, 0.4);
  }

  shopper(slot: Slot): Shopper | undefined {
    return this.shoppers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.shopper(slot);
    if (who) setWalkerStick(who, x, y);
  }

  /** Liegt der Zettel noch offen? */
  reading(who: Shopper): boolean {
    return this.clock.time < who.readUntil;
  }

  atTill(who: Shopper): boolean {
    return distance(who, TILL) < R.tillReach;
  }

  /** A: an der Kasse bezahlen, sonst aus der nächsten Kiste nehmen. */
  grab(slot: Slot): LadenEvent | null {
    const who = this.shopper(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.busyUntil) return null;
    who.busyUntil = now + R.takeS;
    if (this.atTill(who)) return who.basket.length > 0 ? this.pay(who) : { type: 'miss', who };
    const crate = nearestWithin(CRATES, who, R.reach);
    if (!crate || who.basket.length >= R.capacity) return { type: 'miss', who };
    const kind = CRATES.indexOf(crate);
    who.basket.push(kind);
    return { type: 'take', who, kind };
  }

  /** B: das letzte Teil der nächsten Person in den Korb legen, ist niemand da, zurücklegen. */
  smuggle(slot: Slot): LadenEvent | null {
    const who = this.shopper(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.smuggleAt || who.basket.length === 0) return null;
    who.smuggleAt = now + R.smuggleWaitS;
    const kind = who.basket.pop() ?? 0;
    const victim = this.victimOf(who);
    if (!victim) return { type: 'drop', who };
    victim.basket.push(kind);
    victim.safeUntil = now + R.safeS;
    this.tally.count(slot, 'schmuggel');
    return { type: 'smuggle', who, victim };
  }

  victimOf(who: Shopper): Shopper | undefined {
    const now = this.clock.time;
    return nearestWithin(this.shoppers, who, R.reach + 0.3, (other) => {
      return other !== who && now >= other.safeUntil && other.basket.length < R.capacity;
    }) as Shopper | undefined;
  }

  /** Vergleicht Korb und Zettel, jedes Teil zählt so oft, wie es draufsteht. */
  bill({ basket, list }: Shopper): Bill {
    const open = [...list];
    for (const kind of basket) {
      const n = open.indexOf(kind);
      if (n >= 0) open.splice(n, 1);
    }
    const right = list.length - open.length;
    const wrong = basket.length - right;
    return { right, wrong, complete: open.length === 0 && wrong === 0 };
  }

  step(dt: number): LadenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const who of this.shoppers) stepWalker(who, dt, now, WALK, FLOOR);
    resolveBumps(this.shoppers, now, BUMP, FLOOR);
    return [];
  }

  private pay(who: Shopper): LadenEvent {
    const bill = this.bill(who);
    const gain = bill.right - bill.wrong + (bill.complete ? R.bonus : 0);
    this.board.add(who.slot, gain);
    this.tally.count(who.slot, 'falsch', bill.wrong);
    if (bill.complete) this.tally.count(who.slot, 'glatt');
    this.hand(who, 0);
    return { type: 'pay', who, bill, gain };
  }

  private hand(who: Shopper, delayS: number): void {
    const kinds = Array.from({ length: GOODS }, (_, kind) => kind);
    const count = Math.min(R.longest, R.first + who.trips);
    who.list = drawSome(kinds, count, this.rng);
    who.basket = [];
    who.trips++;
    who.readUntil = this.clock.time + delayS + R.showS + count * R.showEachS;
  }
}
