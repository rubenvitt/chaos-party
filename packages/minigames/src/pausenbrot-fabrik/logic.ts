/**
 * Logik von Pausenbrot-Fabrik (rein, MG-151): runde Küche, sechs Kisten im Kreis, am Rand für
 * jeden ein Tresen mit eigener Bestellkarte. Alle teilen sich die Vorräte. Geworfene
 * Zutaten landen auf dem ersten Tresen in Wurfrichtung, egal wem er gehört.
 */
import {
  MatchRules,
  OrderBook,
  OrderDesk,
  createWalker,
  distance,
  polar,
  resolveBumps,
  setWalkerStick,
  stationAt,
  stepWalker,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BROT_RULES = {
  radius: 6.4,
  walk: { speed: 4.7, dashFactor: 1, dashS: 0, dashCooldownS: 1 },
  body: { bodyRadius: 0.45, knockback: 0, stunS: 0 },
  crateRing: 2.5,
  counterRing: 5.7,
  /** So nah muss man an Kiste bzw. Tresen stehen. */
  reach: 1.15,
  serveReach: 1.05,
  /** Wer im Laufen etwas zu früh greift, greift trotzdem (s). */
  graceS: 0.4,
  /** Vorrat je Kiste und Abstand des Nachschubs (s). */
  stock: 2,
  refillS: 2.6,
  throwSpeed: 11,
  throwFar: 7.5,
  /** So nah muss der Wurf an einem Tresen vorbeikommen. */
  catchWide: 0.95,
  layer: 2,
  finish: 3,
  slip: 1,
  /** Jede vierte Bestellung ist ein Goldbrot und bringt am Ende so viel mehr. */
  gold: 0.25,
  goldExtra: 12,
  goal: 60,
} as const;

const R = BROT_RULES;
export const KITCHEN = { kind: 'circle', radius: R.radius } as const;
export const INGREDIENTS = 6;
export const CRATES = Array.from({ length: INGREDIENTS }, (_, kind) => ({
  ...polar((kind / INGREDIENTS) * Math.PI * 2 + Math.PI / 6, R.crateRing),
  kind,
}));

export interface Cook extends WalkerState {
  readonly slot: Slot;
  /** Zutat in der Hand. */
  held: number | null;
  /** So lange gilt ein Griff noch, der kurz vor der Kiste kam. */
  reachUntil: number;
}

export interface Counter {
  readonly slot: Slot;
  readonly x: number;
  readonly z: number;
  readonly desk: OrderDesk;
  /** Goldbrot: Fertig zählt es deutlich mehr. */
  gold: boolean;
}

export interface Tossed {
  readonly id: number;
  readonly slot: Slot;
  readonly kind: number;
  readonly dx: number;
  readonly dz: number;
  readonly fromX: number;
  readonly fromZ: number;
  x: number;
  z: number;
  far: number;
}

export interface BrotEvent {
  readonly type:
    'take' | 'throw' | 'splat' | 'layer' | 'finish' | 'gold' | 'slip' | 'refuse' | 'won';
  readonly slot: Slot;
  readonly x: number;
  readonly z: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'brot', min: 3, text: (name, n) => `${name} schmiert ${n} Pausenbrote.` },
  { kind: 'top', stat: 'wurf', min: 4, text: (name, n) => `${name} trifft ${n}× aus der Luft.` },
  { kind: 'top', stat: 'fremd', min: 1, text: (name, n) => `${name} belegt ${n}× fremde Brote.` },
];

export class BrotLogic extends MatchRules<'brot' | 'wurf' | 'fremd'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cooks: Cook[];
  readonly counters: Counter[];
  readonly stock: number[] = CRATES.map(() => R.stock);
  readonly air: Tossed[] = [];
  winner: Slot | null = null;
  private readonly refillAt: number[] = CRATES.map(() => 0);
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const plan = { kinds: INGREDIENTS, size: (n: number) => (n < 2 ? 3 : 4), strict: true };
    this.counters = slots.map((slot, index) => {
      const at = polar(((index + 0.5) / slots.length) * Math.PI * 2, R.counterRing);
      return { slot, ...at, desk: new OrderDesk(new OrderBook(rng, plan)), gold: false };
    });
    this.cooks = this.counters.map(({ slot, x, z }) => {
      const heading = Math.atan2(-x, -z);
      return { ...createWalker(x * 0.72, z * 0.72, heading), slot, held: null, reachUntil: 0 };
    });
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  cook(slot: Slot): Cook | undefined {
    return this.cooks.find((cook) => cook.slot === slot);
  }

  counter(slot: Slot): Counter | undefined {
    return this.counters.find((counter) => counter.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): null {
    const cook = this.cook(slot);
    if (cook) setWalkerStick(cook, x, y);
    return null;
  }

  /** A: nehmen; wer schon etwas hält, tauscht es gegen die Zutat dieser Kiste. */
  take(slot: Slot): BrotEvent | null {
    const cook = this.cook(slot);
    if (!cook || this.finished) return null;
    const crate = stationAt(CRATES, cook, R.reach);
    if (!crate || (this.stock[crate.kind] ?? 0) <= 0 || cook.held === crate.kind) {
      cook.reachUntil = this.clock.time + R.graceS;
      return null;
    }
    cook.reachUntil = 0;
    if (cook.held !== null) this.stock[cook.held] = (this.stock[cook.held] ?? 0) + 1;
    if (this.stock[crate.kind] === R.stock) {
      this.refillAt[crate.kind] = this.clock.time + R.refillS;
    }
    this.stock[crate.kind] = (this.stock[crate.kind] ?? 0) - 1;
    cook.held = crate.kind;
    return { type: 'take', slot, x: crate.x, z: crate.z };
  }

  /** B: werfen, geradeaus in Blickrichtung. */
  toss(slot: Slot): BrotEvent | null {
    const cook = this.cook(slot);
    if (!cook || this.finished || cook.held === null) return null;
    const { heading, held: kind, x, z } = cook;
    const [dx, dz] = [Math.sin(heading), Math.cos(heading)];
    const start = { fromX: x, fromZ: z, x, z };
    this.air.push({ id: this.serial++, slot, kind, dx, dz, ...start, far: 0 });
    cook.held = null;
    return { type: 'throw', slot, x, z };
  }

  step(dt: number): BrotEvent[] {
    if (this.finished) return [];
    const events: BrotEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const { kind } of CRATES) {
      if ((this.stock[kind] ?? 0) >= R.stock || now < (this.refillAt[kind] ?? 0)) continue;
      this.stock[kind] = (this.stock[kind] ?? 0) + 1;
      this.refillAt[kind] = now + R.refillS;
    }
    for (const cook of this.cooks) stepWalker(cook, dt, now, R.walk, KITCHEN);
    resolveBumps(this.cooks, now, R.body, KITCHEN);
    for (const cook of this.cooks) {
      const until = cook.reachUntil;
      const early = now < until && cook.held === null ? this.take(cook.slot) : null;
      // Der zweite Versuch verlängert die Frist nicht.
      if (!early) cook.reachUntil = until;
      if (early) events.push(early);
      const own = this.counter(cook.slot);
      if (cook.held === null || !own || distance(own, cook) > R.serveReach) continue;
      // Am eigenen Tresen verschenkt niemand aus Versehen eine Lage: Falsches bleibt in der Hand.
      if (!own.desk.open.includes(cook.held)) continue;
      this.lay(own, cook.held, cook.slot, events);
      cook.held = null;
    }
    for (const thing of [...this.air]) this.fly(thing, dt, events);
    return events;
  }

  private fly(thing: Tossed, dt: number, events: BrotEvent[]): void {
    const way = R.throwSpeed * dt;
    thing.x += thing.dx * way;
    thing.z += thing.dz * way;
    thing.far += way;
    const hit = stationAt(this.counters, thing, R.catchWide);
    if (!hit && thing.far < R.throwFar) return;
    this.air.splice(this.air.indexOf(thing), 1);
    const { slot, x, z } = thing;
    if (!hit) {
      events.push({ type: 'splat', slot, x, z });
      return;
    }
    this.tally.count(slot, hit.slot === slot ? 'wurf' : 'fremd');
    this.lay(hit, thing.kind, slot, events);
  }

  private lay(counter: Counter, kind: number, by: Slot, events: BrotEvent[]): void {
    const { desk, slot, x, z } = counter;
    const served = desk.serve(kind);
    if (served === 'falsch') {
      const lost = desk.undo() !== null;
      if (lost) this.board.add(slot, -R.slip);
      events.push({ type: lost ? 'slip' : 'refuse', slot: lost ? slot : by, x, z });
      return;
    }
    this.board.add(slot, R.layer);
    events.push({ type: 'layer', slot, x, z });
    if (served !== 'fertig') return;
    this.tally.count(slot, 'brot');
    this.board.add(slot, R.finish + (counter.gold ? R.goldExtra : 0));
    events.push({ type: counter.gold ? 'gold' : 'finish', slot, x, z });
    desk.next(this.clock.time);
    counter.gold = this.rng.next() < R.gold;
    if (this.board.get(slot) < R.goal || this.winner !== null) return;
    this.winner = slot;
    events.push({ type: 'won', slot, x, z });
  }
}
