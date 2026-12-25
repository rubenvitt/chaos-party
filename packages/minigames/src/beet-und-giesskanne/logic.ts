/**
 * Logik von Beet und Gießkanne (rein, MG-129): A pflanzt auf das Feld unter der Figur, B gießt die
 * Felder um sie herum (alle Farben) und leert die Kanne um einen Schluck. Gegossene Keime blühen
 * nach `growS`, einmal mehr gegossen werden sie riesig. Punkte = was gerade steht. Hasen laufen zum
 * größten zusammenhängenden Beet und fressen es Feld für Feld, bis der Besitzer sie verjagt.
 */
import {
  MatchRules,
  Raster,
  Territory,
  arenaLayout,
  clampToBounds,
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

export const BEET_RULES = {
  cols: 14,
  rows: 10,
  speed: 4.4,
  dashFactor: 1,
  dashS: 0,
  dashCooldownS: 0,
  plantS: 0.18,
  pourS: 0.35,
  /** Schlucke in der Kanne, Reichweite eines Gusses. */
  can: 5,
  pourRadius: 1.3,
  growS: 3,
  /** Punkte je Stufe: Keim, Blüte, Riesenblume. */
  values: [0, 1, 2, 4],
  /** Teich in der Mitte: nachfüllen, solange man dicht daran steht. */
  pondRadius: 1.2,
  refillGap: 2.1,
  refillS: 0.22,
  rabbitFirstS: 8,
  rabbitEveryS: 4,
  rabbitSpeed: 4.2,
  rabbitBiteS: 0.3,
  rabbitBites: 12,
  rabbitFear: 1,
  /** Erst Beete ab dieser Größe locken Hasen an. */
  rabbitFrom: 4,
} as const;

const BUMPS = { bodyRadius: 0.42, knockback: 0, stunS: 0 } as const;

export const ACKER = new Raster(BEET_RULES.cols, BEET_RULES.rows);
export const BEET_ARENA = arenaLayout({
  form: 'eckig',
  halfX: BEET_RULES.cols / 2,
  halfZ: BEET_RULES.rows / 2,
});
export const POND: Point = { x: 0, z: 0 };
/** Felder, auf denen etwas wachsen kann. */
export const PLANTABLE: readonly boolean[] = Array.from(
  { length: ACKER.size },
  (_, cell) => distance(ACKER.center(cell), POND) > BEET_RULES.pondRadius + 0.4,
);

/** 0 = leer, 1 = Keim, 2 = Blüte, 3 = Riesenblume. */
export type Stage = 0 | 1 | 2 | 3;

export type Gardener = WalkerState & {
  readonly slot: Slot;
  can: number;
  busyUntil: number;
  refillAt: number;
};

export interface Rabbit {
  readonly id: number;
  x: number;
  z: number;
  heading: number;
  bites: number;
  biteAt: number | null;
  /** Hoppelt davon. */
  leaving: boolean;
}

export type BeetEvent =
  | { type: 'plant'; slot: Slot; cell: number }
  | { type: 'pour'; slot: Slot; at: Point; cells: number }
  | { type: 'empty'; slot: Slot }
  | { type: 'refill'; slot: Slot; full: boolean }
  | { type: 'bloom'; slot: Slot; cell: number; stage: Stage }
  | { type: 'rabbit'; rabbit: Rabbit }
  | { type: 'bite'; slot: Slot; cell: number }
  | { type: 'scared'; slot: Slot; at: Point };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'riesen',
    min: 2,
    text: (name, n) => `${name} zieht ${n} Riesenblumen groß.`,
  },
  { kind: 'top', stat: 'hasen', text: (name, n) => `${name} verscheucht ${n}× einen Hasen.` },
  {
    kind: 'top',
    stat: 'gefressen',
    min: 3,
    text: (name, n) => `Hasen futtern ${n} Blumen von ${name}.`,
  },
];

export class BeetLogic extends MatchRules<'riesen' | 'hasen' | 'gefressen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly gardeners: Gardener[];
  readonly beds = new Territory(ACKER.size);
  readonly stages: Stage[] = new Array<Stage>(ACKER.size).fill(0);
  /** Wann ein gegossenes Feld die nächste Stufe erreicht; `null` = trocken. */
  readonly growAt: (number | null)[] = new Array<number | null>(ACKER.size).fill(null);
  readonly rabbits: Rabbit[] = [];
  private nextRabbitAt: number = BEET_RULES.rabbitFirstS;
  private count = 0;
  /** Gemerktes größtes Beet: gilt, bis ein Besitzer wechselt oder ein neuer Hase kommt. */
  private largest = { revision: -1, count: 0, bed: [] as readonly number[] };

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.gardeners = slots.map((slot, index) => {
      const sx = index % 3 === 0 ? -1 : 1;
      const sz = index < 2 ? -sx : sx;
      const walker = createWalker(sx * 4.5, sz * 3, Math.atan2(-sx, -sz));
      return { slot, can: BEET_RULES.can, busyUntil: 0, refillAt: 0, ...walker };
    });
  }

  gardener(slot: Slot): Gardener | undefined {
    return this.gardeners.find((gardener) => gardener.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const gardener = this.gardener(slot);
    if (gardener) setWalkerStick(gardener, x, y);
  }

  /** A: auf das leere Feld unter der Figur pflanzen. */
  plant(slot: Slot): BeetEvent | null {
    const gardener = this.gardener(slot);
    const now = this.clock.time;
    if (!gardener || this.finished || now < gardener.busyUntil) return null;
    const cell = ACKER.at(gardener.x, gardener.z);
    if (!PLANTABLE[cell] || this.beds.at(cell) !== 0) return null;
    gardener.busyUntil = now + BEET_RULES.plantS;
    this.beds.claim(cell, slot);
    this.stages[cell] = 1;
    this.growAt[cell] = null;
    return { type: 'plant', slot, cell };
  }

  /** B: gießen, was um die Figur herum trocken ist. */
  pour(slot: Slot): BeetEvent | null {
    const gardener = this.gardener(slot);
    const now = this.clock.time;
    if (!gardener || this.finished || now < gardener.busyUntil) return null;
    gardener.busyUntil = now + BEET_RULES.pourS;
    if (gardener.can === 0) return { type: 'empty', slot };
    gardener.can--;
    const { x, z } = gardener;
    const cells = this.thirsty(gardener);
    for (const cell of cells) this.growAt[cell] = now + BEET_RULES.growS;
    return { type: 'pour', slot, at: { x, z }, cells: cells.length };
  }

  /** Felder in Reichweite eines Gusses, denen Wasser hilft. */
  thirsty(at: Point): number[] {
    return ACKER.within(at.x, at.z, BEET_RULES.pourRadius).filter((cell) => {
      const stage = this.stages[cell] ?? 0;
      return stage > 0 && stage < 3 && this.growAt[cell] === null;
    });
  }

  step(dt: number): BeetEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BeetEvent[] = [];
    const { bounds } = BEET_ARENA;
    for (const gardener of this.gardeners) {
      if (now >= gardener.busyUntil) stepWalker(gardener, dt, now, BEET_RULES, bounds);
      pushOutOf(gardener, [POND], BEET_RULES.pondRadius + 0.3);
      if (gardener.can >= BEET_RULES.can || distance(gardener, POND) > BEET_RULES.refillGap) {
        gardener.refillAt = now + BEET_RULES.refillS;
      } else if (now >= gardener.refillAt) {
        gardener.can++;
        gardener.refillAt = now + BEET_RULES.refillS;
        const full = gardener.can === BEET_RULES.can;
        events.push({ type: 'refill', slot: gardener.slot, full });
      }
    }
    resolveBumps(this.gardeners, now, BUMPS, bounds);
    for (let cell = 0; cell < ACKER.size; cell++) {
      const at = this.growAt[cell] ?? null;
      if (at === null || now < at) continue;
      const slot = this.beds.at(cell);
      const stage = Math.min(3, (this.stages[cell] ?? 0) + 1) as Stage;
      this.growAt[cell] = null;
      this.stages[cell] = stage;
      if (slot === 0) continue;
      if (stage === 3) this.tally.count(slot, 'riesen');
      events.push({ type: 'bloom', slot, cell, stage });
    }
    this.stepRabbits(dt, now, events);
    this.score();
    return events;
  }

  /** Punkte = was gerade steht. */
  private score(): void {
    const sums = [0, 0, 0, 0, 0];
    for (let cell = 0; cell < ACKER.size; cell++) {
      const slot = this.beds.at(cell);
      sums[slot] = (sums[slot] ?? 0) + BEET_RULES.values[this.stages[cell] ?? 0];
    }
    for (const slot of this.slots) this.board.set(slot, sums[slot] ?? 0);
  }

  /** Größtes Beet, das Hasen anlockt (leer = keins groß genug). */
  largestBed(): readonly number[] {
    const { count, largest, beds } = this;
    if (largest.revision !== beds.revision || largest.count !== count) {
      this.largest = { revision: beds.revision, count, bed: this.findLargestBed() };
    }
    return this.largest.bed;
  }

  private findLargestBed(): readonly number[] {
    // Bei Gleichstand trifft es reihum einen anderen, nicht immer den ersten Slot.
    const first = this.count % this.slots.length;
    const order = [...this.slots.slice(first), ...this.slots.slice(0, first)];
    const beds = order.map((slot) => this.beds.largestPatch(slot, ACKER.neighbors));
    const largest = beds.reduce((a, b) => (b.length > a.length ? b : a), []);
    return largest.length >= BEET_RULES.rabbitFrom ? largest : [];
  }

  private stepRabbits(dt: number, now: number, events: BeetEvent[]): void {
    const R = BEET_RULES;
    if (now >= this.nextRabbitAt) {
      this.nextRabbitAt += R.rabbitEveryS;
      if (this.clock.fitsBeforeEnd(3) && this.largestBed().length > 0) {
        const rabbit = this.arrive();
        this.rabbits.push(rabbit);
        events.push({ type: 'rabbit', rabbit });
      }
    }
    for (const rabbit of [...this.rabbits]) {
      const bed = rabbit.leaving ? [] : this.largestBed();
      // Nur wem das Beet gehört, der verjagt den Hasen: Die anderen freut er ja.
      const owner = this.beds.at(bed[0] ?? -1);
      const chaser = this.gardeners.find(
        (gardener) => gardener.slot === owner && distance(gardener, rabbit) < R.rabbitFear,
      );
      if (chaser) {
        rabbit.leaving = true;
        rabbit.heading = Math.atan2(rabbit.x - chaser.x, rabbit.z - chaser.z);
        this.tally.count(chaser.slot, 'hasen');
        events.push({ type: 'scared', slot: chaser.slot, at: { x: rabbit.x, z: rabbit.z } });
      }
      const gap = (cell: number) => distance(ACKER.center(cell), rabbit);
      const cell =
        bed.length > 0 && !rabbit.leaving ? bed.reduce((a, b) => (gap(b) < gap(a) ? b : a)) : null;
      if (cell === null) {
        rabbit.leaving = true;
        this.hop(rabbit, R.rabbitSpeed * 1.6, dt);
        const { halfX, halfZ } = BEET_ARENA.area;
        if (Math.abs(rabbit.x) > halfX || Math.abs(rabbit.z) > halfZ) {
          this.rabbits.splice(this.rabbits.indexOf(rabbit), 1);
        }
        continue;
      }
      if (gap(cell) > 0.3) {
        const { x, z } = ACKER.center(cell);
        rabbit.heading = Math.atan2(x - rabbit.x, z - rabbit.z);
        rabbit.biteAt = null;
        this.hop(rabbit, R.rabbitSpeed, dt);
        continue;
      }
      rabbit.biteAt ??= now + R.rabbitBiteS;
      if (now < rabbit.biteAt) continue;
      rabbit.biteAt = null;
      this.beds.claim(cell, 0);
      this.stages[cell] = 0;
      this.growAt[cell] = null;
      if (owner !== 0) {
        this.tally.count(owner, 'gefressen');
        events.push({ type: 'bite', slot: owner, cell });
      }
      if (++rabbit.bites >= R.rabbitBites) rabbit.leaving = true;
    }
  }

  private hop(rabbit: Rabbit, speed: number, dt: number): void {
    rabbit.x += Math.sin(rabbit.heading) * speed * dt;
    rabbit.z += Math.cos(rabbit.heading) * speed * dt;
  }

  /** Ein Hase kommt von einer zufälligen Stelle am Rand. */
  private arrive(): Rabbit {
    const angle = this.rng.next() * Math.PI * 2;
    const { halfX, halfZ } = BEET_ARENA.area;
    const edge = { kind: 'rect', halfX: halfX - 0.3, halfZ: halfZ - 0.3 } as const;
    const at = clampToBounds(Math.cos(angle) * 30, Math.sin(angle) * 30, edge);
    const heading = Math.atan2(-at.x, -at.z);
    return { id: ++this.count, ...at, heading, bites: 0, biteAt: null, leaving: false };
  }
}
