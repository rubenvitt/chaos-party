/**
 * Logik von Laternen-Lichter (rein, MG-127): A wirkt auf die nächste Laterne in Reichweite: dunkel
 * wird angezündet, fremd ausgepustet, eigen nachgestellt. Jeder Griff kostet kurz Zeit, daneben
 * auch. Brennende Laternen bringen laufend Punkte; nach `flickerS` flackern sie, nach `mothS`
 * löschen die Motten sie.
 */
import {
  MatchRules,
  Territory,
  arenaLayout,
  createWalker,
  distance,
  pushOutOf,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const LATERNEN_RULES = {
  halfX: 9.5,
  halfZ: 7,
  speed: 4.8,
  dashFactor: 1,
  dashS: 0,
  dashCooldownS: 0,
  lanterns: 15,
  /** Mindestabstand zweier Laternen. */
  spread: 2.9,
  reach: 1.5,
  /** So lange steht man bei jedem Griff, daneben etwas länger. */
  handS: 0.4,
  missS: 0.8,
  /** Auspusten braucht Puste. */
  blowS: 0.9,
  /** Punkte je Sekunde und Laterne. */
  glow: 1,
  flickerS: 7,
  mothS: 10,
} as const;

const BUMPS = { bodyRadius: 0.45, knockback: 0, stunS: 0 } as const;

export const LATERNEN_ARENA = arenaLayout({
  form: 'eckig',
  halfX: LATERNEN_RULES.halfX,
  halfZ: LATERNEN_RULES.halfZ,
});

export type Lighter = WalkerState & { readonly slot: Slot; busyUntil: number };

export type LaternenEvent =
  | { type: 'light' | 'blow' | 'trim'; slot: Slot; lantern: number }
  | { type: 'miss'; slot: Slot }
  | { type: 'moths'; slot: Slot; lantern: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'pusten',
    min: 3,
    text: (name, n) => `${name} pustet ${n} fremde Lichter aus.`,
  },
  { kind: 'top', stat: 'pflege', min: 3, text: (name, n) => `${name} stellt ${n}× nach.` },
  {
    kind: 'top',
    stat: 'motten',
    min: 2,
    text: (name, n) => `Motten holen sich ${n} Lichter von ${name}.`,
  },
];

export class LaternenLogic extends MatchRules<'pusten' | 'pflege' | 'motten'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly lighters: Lighter[];
  readonly spots: readonly Point[];
  readonly lights: Territory;
  /** Seit wann eine Laterne brennt bzw. nachgestellt ist. */
  readonly since: number[];
  private readonly glow = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.lighters = slots.map((slot, index) => {
      const sx = index % 3 === 0 ? -1 : 1;
      const sz = index < 2 ? -sx : sx;
      return { slot, busyUntil: 0, ...createWalker(sx * 2, sz * 1.6, Math.atan2(sx, sz)) };
    });
    this.spots = placeLanterns(rng);
    this.lights = new Territory(this.spots.length);
    this.since = this.spots.map(() => 0);
  }

  lighter(slot: Slot): Lighter | undefined {
    return this.lighters.find((lighter) => lighter.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const lighter = this.lighter(slot);
    if (lighter) setWalkerStick(lighter, x, y);
  }

  /** Nächste Laterne in Reichweite, sonst `null`. */
  reachable(at: Point): number | null {
    const gaps = this.spots.map((spot) => distance(spot, at));
    const best = gaps.indexOf(Math.min(...gaps));
    return (gaps[best] ?? Infinity) <= LATERNEN_RULES.reach ? best : null;
  }

  /** Brennt so lange (s); dunkel = 0. */
  age(lantern: number): number {
    return this.lights.at(lantern) === 0 ? 0 : this.clock.time - (this.since[lantern] ?? 0);
  }

  /** A: anzünden, auspusten oder nachstellen. */
  handle(slot: Slot): LaternenEvent | null {
    const lighter = this.lighter(slot);
    const now = this.clock.time;
    if (!lighter || this.finished || now < lighter.busyUntil) return null;
    const lantern = this.reachable(lighter);
    lighter.busyUntil = now + (lantern === null ? LATERNEN_RULES.missS : LATERNEN_RULES.handS);
    if (lantern === null) return { type: 'miss', slot };
    const spot = this.spots[lantern];
    if (spot) lighter.heading = Math.atan2(spot.x - lighter.x, spot.z - lighter.z);
    const owner = this.lights.at(lantern);
    if (owner !== 0 && owner !== slot) {
      lighter.busyUntil = now + LATERNEN_RULES.blowS;
      this.lights.claim(lantern, 0);
      this.tally.count(slot, 'pusten');
      return { type: 'blow', slot, lantern };
    }
    this.lights.claim(lantern, slot);
    this.since[lantern] = now;
    if (owner === 0) return { type: 'light', slot, lantern };
    this.tally.count(slot, 'pflege');
    return { type: 'trim', slot, lantern };
  }

  step(dt: number): LaternenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: LaternenEvent[] = [];
    const { bounds } = LATERNEN_ARENA;
    for (const lighter of this.lighters) {
      if (now >= lighter.busyUntil) stepWalker(lighter, dt, now, LATERNEN_RULES, bounds);
      pushOutOf(lighter, this.spots, 0.75);
    }
    resolveBumps(this.lighters, now, BUMPS, bounds);
    for (const [lantern, owner] of this.lights.owners.entries()) {
      if (owner === 0) continue;
      this.glow.set(owner, (this.glow.get(owner) ?? 0) + dt * LATERNEN_RULES.glow);
      if (this.age(lantern) < LATERNEN_RULES.mothS) continue;
      this.lights.claim(lantern, 0);
      this.tally.count(owner, 'motten');
      events.push({ type: 'moths', slot: owner, lantern });
    }
    for (const slot of this.slots) this.board.set(slot, Math.floor(this.glow.get(slot) ?? 0));
    return events;
  }
}

/** Laternen mit Abstand verteilen, spiegelgleich zur Mitte: Niemand startet näher dran. */
function placeLanterns(rng: MinigameRng): Point[] {
  const { halfX, halfZ, lanterns, spread } = LATERNEN_RULES;
  const spots: Point[] = [{ x: 0, z: 0 }];
  for (let tries = 0; spots.length < lanterns && tries < 4000; tries++) {
    const x = (rng.next() * 2 - 1) * (halfX - 1.2);
    const z = (rng.next() * 2 - 1) * (halfZ - 1.2);
    const pair = [
      { x, z },
      { x: -x, z: -z },
    ];
    const free = pair.every((spot) => spots.every((other) => distance(spot, other) >= spread));
    if (free && Math.hypot(x, z) * 2 >= spread) spots.push(...pair);
  }
  return spots;
}
