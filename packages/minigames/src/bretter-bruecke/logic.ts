/**
 * Logik der Bretter-Brücke (rein, MG-176): Auf der Insel liegen Bretter. Zwei tragen eins an beiden
 * Enden, das Brett folgt der Mitte aus beiden Sticks. Am eigenen Steg fällt es in den Bach und wird
 * Teil der Brücke. Allein schleift man es nur mühsam. Ist die Brücke fertig, spült das Wasser sie weg.
 */
import {
  createRod,
  createWalker,
  distance,
  fixLength,
  keepApart,
  moveEnd,
  PairRules,
  rodPoint,
  setWalkerStick,
  stepWalker,
  strollRules,
  clampToRect,
  type Crews,
  type HighlightRule,
  type Point,
  type Rod,
  type Side,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PLANK_RULES = {
  halfX: 6,
  halfZ: 3.7,
  body: 0.42,
  walk: [4.6, 5, 4.6],
  /** Tempo zu zweit und allein (nach Größe der Seite), lange Bretter bremsen. */
  carry: 3.9,
  drag: [2.6, 3.4, 1.15],
  reach: 0.95,
  planks: 5,
  growS: 1.5,
  kinds: [
    { length: 1.7, points: 2, slow: 1, units: 1 },
    { length: 2.8, points: 4, slow: 0.8, units: 2 },
  ],
  /** Steg jeder Seite und wie nah die Mitte des Bretts heranmuss. */
  jetty: 5.5,
  jettyR: 1.5,
  /** So viele Stücke braucht die Brücke. */
  units: 5,
  done: 5,
} as const;

export interface Plank {
  readonly id: number;
  readonly kind: 0 | 1;
  readonly rod: Rod;
  readonly hands: { a: Slot | null; b: Slot | null };
}

export interface Porter extends WalkerState {
  readonly slot: Slot;
  readonly side: Side;
}

export type PlankEvent =
  | { readonly type: 'grab' | 'drop'; readonly at: Point }
  | {
      readonly type: 'lay' | 'bridge';
      readonly side: Side;
      readonly plank: Plank;
      readonly points: number;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'bruecke',
    text: (name, n) => `${name} baut ${n === 1 ? 'eine Brücke' : `${n} Brücken`} fertig.`,
  },
  { kind: 'top', stat: 'lang', min: 2, text: (name, n) => `${name} schleppt ${n} lange Bretter.` },
  {
    kind: 'top',
    stat: 'brett',
    min: 3,
    text: (name, n) => `${name} bringt ${n} Bretter ans Ziel.`,
  },
];

export class PlankLogic extends PairRules<'brett' | 'lang' | 'bruecke'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly porters: readonly Porter[];
  readonly planks: Plank[] = [];
  /** Gelegte Bretter je Brücke. */
  readonly bridges: readonly [Plank['kind'][], Plank['kind'][]] = [[], []];
  private nextId = 0;
  private growAt = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    this.porters = slots.map((slot) => {
      const side = this.sideOf(slot);
      const crew = this.crews[side];
      const z = crew.length > 1 ? (crew.indexOf(slot) === 0 ? 1.2 : -1.2) : 0;
      return { slot, side, ...createWalker(side === 0 ? -4 : 4, z) };
    });
    while (this.planks.length < PLANK_RULES.planks) this.grow();
  }

  porter(slot: Slot): Porter | undefined {
    return this.porters.find((who) => who.slot === slot);
  }

  /** Brett, das jemand hält. */
  held(slot: Slot): Plank | undefined {
    return this.planks.find(({ hands }) => hands.a === slot || hands.b === slot);
  }

  jetty(side: Side): Point {
    return { x: (side === 0 ? -1 : 1) * PLANK_RULES.jetty, z: 0 };
  }

  private grow(): void {
    // Neue Bretter treiben in der Mitte an, für beide Seiten gleich weit.
    const lane = [0, 1.5, -1.5, 2.7, -2.7].find((z) =>
      this.planks.every(
        ({ rod }) =>
          Math.abs(rodPoint(rod, 0.5).z - z) > 0.9 || Math.abs(rodPoint(rod, 0.5).x) > 1.6,
      ),
    );
    if (lane === undefined) return;
    const kind = this.rng.next() < 0.45 ? 1 : 0;
    const at = { x: 0, z: lane };
    const { length } = PLANK_RULES.kinds[kind];
    const rod = createRod(at, Math.PI / 2 + (this.rng.next() - 0.5) * 0.3, length);
    this.planks.push({ id: this.nextId++, kind, rod, hands: { a: null, b: null } });
  }

  setStick(slot: Slot, x: number, y: number): null {
    this.stir(slot, Math.hypot(x, y) > 0.1 || this.held(slot) !== undefined);
    const who = this.porter(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  /** A halten: freies Brettende in Reichweite packen. */
  press(slot: Slot): PlankEvent | null {
    this.stir(slot, true);
    const who = this.porter(slot);
    if (!who || this.held(slot)) return null;
    let best: { plank: Plank; end: 'a' | 'b'; gap: number } | null = null;
    for (const plank of this.planks) {
      for (const end of ['a', 'b'] as const) {
        const gap = distance(plank.rod[end], who);
        if (plank.hands[end] !== null || gap > (best?.gap ?? PLANK_RULES.reach)) continue;
        best = { plank, end, gap };
      }
    }
    if (!best) return null;
    best.plank.hands[best.end] = slot;
    return { type: 'grab', at: { x: who.x, z: who.z } };
  }

  release(slot: Slot): PlankEvent | null {
    const who = this.porter(slot);
    const plank = this.held(slot);
    this.stir(slot, who !== undefined && Math.hypot(who.stickX, who.stickY) > 0.1);
    if (!who || !plank) return null;
    if (plank.hands.a === slot) plank.hands.a = null;
    else plank.hands.b = null;
    return { type: 'drop', at: { x: who.x, z: who.z } };
  }

  step(dt: number): PlankEvent[] {
    if (this.finished) return [];
    const R = PLANK_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const isle = { kind: 'rect', halfX: R.halfX - 0.35, halfZ: R.halfZ - 0.35 } as const;
    for (const who of this.porters) {
      if (this.held(who.slot)) continue;
      stepWalker(who, dt, now, strollRules(this.bySize(who.side, R.walk)), isle);
    }
    const free = this.porters.filter((who) => !this.held(who.slot));
    keepApart(free, R.body, isle);
    for (const plank of this.planks) this.carry(plank, dt);
    const events = this.planks.flatMap((plank) => this.deliver(plank));
    if (this.planks.length < R.planks && now >= this.growAt) {
      this.growAt = now + R.growS;
      this.grow();
    }
    return events;
  }

  private carry(plank: Plank, dt: number): void {
    const R = PLANK_RULES;
    const { hands, rod } = plank;
    const [a, b] = [hands.a, hands.b].map((slot) =>
      slot === null ? undefined : this.porter(slot),
    );
    if (!a && !b) return;
    const { slow } = R.kinds[plank.kind];
    const both = a !== undefined && b !== undefined;
    const speed = (who: Porter) => (both ? R.carry : this.bySize(who.side, R.drag)) * slow;
    if (a) moveEnd(rod.a, { x: a.stickX, y: a.stickY }, speed(a) * dt);
    if (b) moveEnd(rod.b, { x: b.stickX, y: b.stickY }, speed(b) * dt);
    for (let n = 0; n < 2; n++) {
      fixLength(rod, both ? 0.5 : a ? 0 : 1);
      for (const end of [rod.a, rod.b])
        Object.assign(end, clampToRect(end.x, end.z, R.halfX - 0.2, R.halfZ - 0.3));
    }
    for (const [who, end] of [
      [a, rod.a],
      [b, rod.b],
    ] as const) {
      if (!who) continue;
      Object.assign(who, { x: end.x, z: end.z });
      const middle = rodPoint(rod, 0.5);
      who.heading = Math.atan2(middle.x - end.x, middle.z - end.z);
    }
  }

  private deliver(plank: Plank): PlankEvent[] {
    const R = PLANK_RULES;
    const middle = rodPoint(plank.rod, 0.5);
    const holders = [plank.hands.a, plank.hands.b].filter((slot) => slot !== null);
    for (const side of [0, 1] as const) {
      const ours = holders.filter((slot) => this.sideOf(slot) === side);
      if (ours.length === 0 || ours.length < holders.length) continue;
      if (distance(middle, this.jetty(side)) > R.jettyR) continue;
      this.planks.splice(this.planks.indexOf(plank), 1);
      this.growAt = Math.max(this.growAt, this.clock.time + 0.6);
      const bridge = this.bridges[side];
      bridge.push(plank.kind);
      const { points } = R.kinds[plank.kind];
      const share = Math.floor(points / ours.length);
      for (const slot of ours) {
        this.board.add(slot, share);
        this.tally.count(slot, 'brett');
        if (plank.kind === 1) this.tally.count(slot, 'lang');
      }
      const events: PlankEvent[] = [{ type: 'lay', side, plank, points }];
      const units = bridge.reduce<number>((sum, kind) => sum + R.kinds[kind].units, 0);
      if (units < R.units) return events;
      bridge.length = 0;
      this.credit(side, R.done);
      for (const slot of this.hands(side)) this.tally.count(slot, 'bruecke');
      return [...events, { type: 'bridge', side, plank, points: R.done }];
    }
    return [];
  }
}
