/**
 * Logik von Wasserbomben-Füllen (rein, MG-059): Enten schwimmen im Kreis, für alle dieselben. A
 * halten füllt den Ballon, loslassen wirft ihn auf die Stelle vor der eigenen Figur. Große Ballons
 * spritzen weiter und zählen mehr. Wann genau einer platzt, verrät nur sein Zittern.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

const TURN = Math.PI * 2;

export const BOMBEN_RULES = {
  /** Radius der Schwimmbahn und Zahl der Enten. */
  ring: 2.9,
  ducks: 7,
  /** Tempo der Enten (Radiant/s, von bis); ab und zu kehren alle um. */
  swim: [0.45, 0.95],
  turnEveryS: [4.5, 8],
  turnNoticeS: 0.9,
  /** Füllung 1 = prall; so lange dauert das. Ab `shakeFrom` zittert der Ballon. */
  fillS: 1.5,
  shakeFrom: 0.8,
  burst: [1.04, 1.4],
  minSize: 0.12,
  flightS: 0.4,
  /** Spritzweite auf der Bahn (m): Grundweite plus Zuschlag je Füllung. */
  splash: 0.42,
  splashPerSize: 0.65,
  /** Punkte je Treffer: 1 bis 6 nach Füllung. */
  pointsPerSize: 5,
  golden: 2,
  diveS: 2.4,
  wetS: 1.3,
} as const;

export interface Duck {
  readonly id: number;
  angle: number;
  golden: boolean;
  /** Abgetaucht bis. */
  diveUntil: number;
}

export interface Bomb {
  readonly id: number;
  readonly slot: Slot;
  readonly size: number;
  readonly thrownAt: number;
  readonly landAt: number;
}

export interface Filler {
  readonly slot: Slot;
  /** Stelle am Becken, vor der die eigenen Ballons landen. */
  readonly angle: number;
  since: number | null;
  burstAt: number;
  wetUntil: number;
}

export interface BombenEvent {
  readonly type: 'throw' | 'pfft' | 'burst' | 'splash' | 'hit' | 'turn';
  readonly slot?: Slot;
  readonly size?: number;
  readonly points?: number;
  readonly duck?: Duck;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'platzer', min: 2, text: (name, n) => `Bei ${name} platzen ${n} Ballons.` },
  { kind: 'top', stat: 'doppel', min: 1, text: (name, n) => `${name} trifft ${n}× zwei Enten.` },
  { kind: 'top', stat: 'gold', min: 2, text: (name, n) => `${name} erwischt ${n} goldene Enten.` },
];

/** Kürzester Winkelabstand (0 … π). */
export function arcGap(a: number, b: number): number {
  const gap = Math.abs(a - b) % TURN;
  return Math.min(gap, TURN - gap);
}

export class BombenLogic extends MatchRules<'platzer' | 'doppel' | 'gold'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly fillers: Filler[];
  readonly ducks: Duck[];
  bombs: Bomb[] = [];
  /** Tempo mit Richtung und wann alle umkehren. */
  swim: number;
  turnAt: number;
  private serial = 0;
  private warned = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const { ducks } = BOMBEN_RULES;
    this.fillers = slots.map((slot, index) => {
      const angle = -Math.PI * 0.75 + (index / slots.length) * TURN;
      return { slot, angle, since: null, burstAt: this.weakness(), wetUntil: 0 };
    });
    this.ducks = Array.from({ length: ducks }, (_, id) => {
      const angle = ((id + rng.next() * 0.5) / ducks) * TURN;
      return { id, angle, golden: id === 0, diveUntil: 0 };
    });
    this.swim = this.between(BOMBEN_RULES.swim);
    this.turnAt = this.between(BOMBEN_RULES.turnEveryS);
  }

  filler(slot: Slot): Filler | undefined {
    return this.fillers.find((filler) => filler.slot === slot);
  }

  /** Füllung des Ballons in der Hand (0 = keiner). */
  size(filler: Filler): number {
    return filler.since === null ? 0 : (this.clock.time - filler.since) / BOMBEN_RULES.fillS;
  }

  /** Reichweite eines Treffers auf der Schwimmbahn (Radiant). */
  reach(size: number): number {
    const { splash, splashPerSize, ring } = BOMBEN_RULES;
    return (splash + Math.min(1, size) * splashPerSize) / ring;
  }

  /** Kehren die Enten gleich um? */
  get turning(): boolean {
    return this.clock.time >= this.turnAt - BOMBEN_RULES.turnNoticeS;
  }

  fill(slot: Slot): null {
    const me = this.filler(slot);
    const now = this.clock.time;
    if (me && !this.finished && now >= me.wetUntil) me.since ??= now;
    return null;
  }

  release(slot: Slot): BombenEvent | null {
    const me = this.filler(slot);
    if (!me || me.since === null || this.finished) return null;
    const size = Math.min(1, this.size(me));
    me.since = null;
    if (size < BOMBEN_RULES.minSize) return { type: 'pfft', slot };
    me.burstAt = this.weakness();
    const thrownAt = this.clock.time;
    const landAt = thrownAt + BOMBEN_RULES.flightS;
    this.bombs.push({ id: this.serial++, slot, size, thrownAt, landAt });
    return { type: 'throw', slot, size };
  }

  step(dt: number): BombenEvent[] {
    if (this.finished) return [];
    const R = BOMBEN_RULES;
    const events: BombenEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (this.turning && !this.warned) {
      this.warned = true;
      events.push({ type: 'turn' });
    }
    if (now >= this.turnAt) {
      this.warned = false;
      this.turnAt = now + this.between(R.turnEveryS);
      this.swim = -Math.sign(this.swim) * this.between(R.swim) * (1 + this.clock.progress * 0.3);
    }
    for (const duck of this.ducks) duck.angle += this.swim * dt;
    for (const me of this.fillers) {
      if (this.size(me) < me.burstAt) continue;
      me.since = null;
      me.wetUntil = now + R.wetS;
      me.burstAt = this.weakness();
      this.tally.count(me.slot, 'platzer');
      events.push({ type: 'burst', slot: me.slot });
    }
    const landed = this.bombs.filter(({ landAt }) => now >= landAt);
    this.bombs = this.bombs.filter(({ landAt }) => now < landAt);
    for (const bomb of landed) this.land(bomb, events, now);
    return events;
  }

  private land({ slot, size }: Bomb, events: BombenEvent[], now: number): void {
    const R = BOMBEN_RULES;
    const angle = this.filler(slot)?.angle ?? 0;
    events.push({ type: 'splash', slot, size });
    const hits = this.ducks.filter(({ diveUntil, angle: at }) => {
      return now >= diveUntil && arcGap(at, angle) <= this.reach(size);
    });
    if (hits.length > 1) this.tally.count(slot, 'doppel');
    for (const duck of hits) {
      const points = (1 + Math.floor(size * R.pointsPerSize)) * (duck.golden ? R.golden : 1);
      if (duck.golden) this.tally.count(slot, 'gold');
      duck.diveUntil = now + R.diveS;
      this.board.add(slot, points);
      events.push({ type: 'hit', slot, points, duck });
    }
  }

  private weakness(): number {
    return this.between(BOMBEN_RULES.burst);
  }

  private between([low, high]: readonly [number, number]): number {
    return low + this.rng.next() * (high - low);
  }
}
