/**
 * Logik von Gartenzaun (rein, MG-124): Pfosten stehen auf den Ecken des Rasters. A steckt einen an
 * der nächsten Ecke; reicht die Latte nicht bis dorthin oder sind die Pfosten alle, beginnt ein
 * neuer Zaun. A am ersten Pfosten schließt den Zaun: Alle Felder darin gehören dem Slot, auch
 * fremde. Die Ziege läuft zum nächsten offenen Zaun und frisst ihn, vor Figuren flieht sie.
 */
import {
  MatchRules,
  Raster,
  Territory,
  arenaLayout,
  clampToBounds,
  createWalker,
  distance,
  insidePolygon,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ZAUN_RULES = {
  cols: 14,
  rows: 10,
  speed: 4.6,
  dashFactor: 1,
  dashS: 0,
  dashCooldownS: 0,
  maxPosts: 6,
  /** So weit reicht eine Latte. */
  maxSpan: 3.7,
  goatSpeed: 2.3,
  goatFlee: 5,
  goatFearRadius: 1.7,
  goatFearS: 2.6,
  goatEatS: 0.7,
  goatFirstS: 5,
} as const;

const BUMPS = { bodyRadius: 0.4, knockback: 0, stunS: 0 } as const;

export const BEET = new Raster(ZAUN_RULES.cols, ZAUN_RULES.rows);
export const ZAUN_ARENA = arenaLayout({
  form: 'insel',
  halfX: ZAUN_RULES.cols / 2 + 0.4,
  halfZ: ZAUN_RULES.rows / 2 + 0.4,
  height: 0.6,
});

export type Fencer = WalkerState & { readonly slot: Slot; posts: Point[] };

export interface Goat {
  x: number;
  z: number;
  heading: number;
  scaredUntil: number;
  /** Knabbert an diesem Zaun bis `eatUntil`. */
  prey: Slot | null;
  eatUntil: number;
}

export type ZaunEvent =
  | { type: 'post'; slot: Slot; at: Point; fresh: boolean }
  | { type: 'closed'; slot: Slot; posts: readonly Point[]; cells: number; stolen: number }
  | { type: 'eaten'; slot: Slot; at: Point }
  | { type: 'scared'; at: Point };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'groesster',
    min: 9,
    text: (name, n) => `${name} zäunt ${n} Felder auf einmal ein.`,
  },
  {
    kind: 'top',
    stat: 'geklaut',
    min: 6,
    text: (name, n) => `${name} schnappt anderen ${n} Felder weg.`,
  },
  {
    kind: 'top',
    stat: 'gefressen',
    min: 2,
    text: (name, n) => `Die Ziege frisst ${name} ${n} Zäune weg.`,
  },
];

/** Nächste Rasterecke zu einem Punkt. */
export function cornerAt({ x, z }: Point): { x: number; z: number } {
  const { cols, rows } = ZAUN_RULES;
  return clampToBounds(Math.round(x + cols / 2) - cols / 2, Math.round(z + rows / 2) - rows / 2, {
    kind: 'rect',
    halfX: cols / 2,
    halfZ: rows / 2,
  });
}

export class ZaunLogic extends MatchRules<'groesster' | 'geklaut' | 'gefressen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly fencers: Fencer[];
  readonly garden = new Territory(BEET.size);
  readonly goat: Goat;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.fencers = slots.map((slot, index) => {
      const sx = index % 3 === 0 ? -1 : 1;
      const sz = index < 2 ? -sx : sx;
      return { slot, posts: [], ...createWalker(sx * 4.5, sz * 3) };
    });
    this.goat = { x: 0, z: 0, heading: 0, scaredUntil: 0, prey: null, eatUntil: 0 };
  }

  fencer(slot: Slot): Fencer | undefined {
    return this.fencers.find((fencer) => fencer.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const fencer = this.fencer(slot);
    if (fencer) setWalkerStick(fencer, x, y);
  }

  /** Felder in einem geschlossenen Zaun. */
  enclosed(posts: readonly Point[]): number[] {
    return BEET.where((center) => insidePolygon(center, posts));
  }

  /** A: Pfosten stecken oder den Zaun schließen. */
  plant(slot: Slot): ZaunEvent | null {
    const fencer = this.fencer(slot);
    if (!fencer || this.finished) return null;
    const { maxPosts, maxSpan } = ZAUN_RULES;
    const at = cornerAt(fencer);
    const { posts } = fencer;
    const first = posts[0];
    const last = posts.at(-1);
    if (last && distance(last, at) < 0.1) return null;
    const reaches = last !== undefined && distance(last, at) <= maxSpan;
    if (first && reaches && posts.length >= 3 && distance(first, at) < 0.1) {
      return this.close(fencer);
    }
    const grows =
      reaches && posts.length < maxPosts && posts.every((post) => distance(post, at) > 0.1);
    fencer.posts = grows ? [...posts, at] : [at];
    return { type: 'post', slot, at, fresh: !grows };
  }

  private close(fencer: Fencer): ZaunEvent {
    const { slot, posts } = fencer;
    const cells = this.enclosed(posts);
    let stolen = 0;
    for (const cell of cells) {
      const before = this.garden.claim(cell, slot);
      if (before !== 0 && before !== slot) stolen++;
    }
    fencer.posts = [];
    if (this.goat.prey === slot) this.goat.prey = null;
    this.tally.peak(slot, 'groesster', cells.length);
    this.tally.count(slot, 'geklaut', stolen);
    for (const other of this.slots) this.board.set(other, this.garden.count(other));
    return { type: 'closed', slot, posts, cells: cells.length, stolen };
  }

  step(dt: number): ZaunEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const fencer of this.fencers) {
      stepWalker(fencer, dt, now, ZAUN_RULES, ZAUN_ARENA.bounds);
    }
    resolveBumps(this.fencers, now, BUMPS, ZAUN_ARENA.bounds);
    return now < ZAUN_RULES.goatFirstS ? [] : this.stepGoat(dt, now);
  }

  private stepGoat(dt: number, now: number): ZaunEvent[] {
    const { goat } = this;
    const R = ZAUN_RULES;
    const near = this.fencers
      .filter((fencer) => distance(fencer, goat) < R.goatFearRadius)
      .sort((a, b) => distance(a, goat) - distance(b, goat))[0];
    const events: ZaunEvent[] = [];
    if (near) {
      if (now >= goat.scaredUntil) events.push({ type: 'scared', at: { x: goat.x, z: goat.z } });
      goat.scaredUntil = now + R.goatFearS;
      goat.heading = Math.atan2(goat.x - near.x, goat.z - near.z);
      goat.prey = null;
    }
    if (now < goat.scaredUntil) {
      this.walkGoat(R.goatFlee * Math.max(0.15, (goat.scaredUntil - now) / R.goatFearS), dt);
      return events;
    }
    const target = this.fencers
      .flatMap((fencer) => fencer.posts.map((post) => ({ slot: fencer.slot, post })))
      .sort((a, b) => distance(a.post, goat) - distance(b.post, goat))[0];
    if (!target) {
      goat.prey = null;
      return events;
    }
    const gap = distance(target.post, goat);
    if (gap > 0.55) {
      goat.prey = null;
      goat.heading = Math.atan2(target.post.x - goat.x, target.post.z - goat.z);
      this.walkGoat(R.goatSpeed, dt);
      return events;
    }
    if (goat.prey !== target.slot) {
      goat.prey = target.slot;
      goat.eatUntil = now + R.goatEatS;
    } else if (now >= goat.eatUntil) {
      const victim = this.fencer(target.slot);
      if (victim) victim.posts = [];
      goat.prey = null;
      this.tally.count(target.slot, 'gefressen');
      events.push({ type: 'eaten', slot: target.slot, at: target.post });
    }
    return events;
  }

  private walkGoat(speed: number, dt: number): void {
    const { goat } = this;
    const x = goat.x + Math.sin(goat.heading) * speed * dt;
    const z = goat.z + Math.cos(goat.heading) * speed * dt;
    ({ x: goat.x, z: goat.z } = clampToBounds(x, z, ZAUN_ARENA.bounds));
  }
}
