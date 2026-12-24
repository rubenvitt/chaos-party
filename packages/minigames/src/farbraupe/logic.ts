/**
 * Logik von Farbraupe (rein, MG-099): Die Riesenraupe zeigt allen dieselbe Farbfolge, jeder frisst
 * sie in seinem Tempo ab. Hat jemand die Folge geschafft oder ist die Zeit um, kommt eine neue.
 * Blätter wechseln nach einer Weile die Farbe und kündigen das an. Wer zuerst ausgewachsen ist,
 * gewinnt.
 */
import {
  createWalker,
  distance,
  drawSequence,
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

export const RAUPEN_RULES = {
  halfX: 7.2,
  halfZ: 4,
  kinds: 5,
  leaves: 13,
  length: 5,
  goal: 11,
  showS: 2.8,
  feedS: 13,
  /** Nach der ersten fertigen Folge haben die anderen noch so lange. */
  restS: 1.5,
  speed: 4.3,
  reach: 1.1,
  chewS: 0.4,
  missS: 0.55,
  /** Blatt: so lange eine Farbe, davon am Ende so lange im Wechsel. */
  leafS: [5, 11],
  turnS: 1.3,
  regrowS: 1.1,
  biteWaitS: 3,
  safeS: 3.5,
  link: 0.5,
} as const;
const R = RAUPEN_RULES;

const FIELD: Bounds = { kind: 'rect', halfX: R.halfX, halfZ: R.halfZ };
const WALK = { speed: R.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: 0.4, knockback: 0, stunS: 0 };

export interface Leaf extends Point {
  readonly id: number;
  kind: number;
  /** Nächste Farbe und wann sie da ist. */
  next: number;
  turnAt: number;
  grownAt: number;
}

export interface Crawler extends WalkerState {
  readonly slot: Slot;
  /** Glieder hinter dem Kopf, vorn das erste. */
  readonly tail: { x: number; z: number }[];
  /** Wie weit man in der Folge ist. */
  step: number;
  busyUntil: number;
  biteAt: number;
  safeUntil: number;
}

export type RaupenEvent =
  | { readonly type: 'show' }
  | { readonly type: 'hide' }
  | { readonly type: 'miss'; readonly who: Crawler }
  | { readonly type: 'right' | 'wrong'; readonly who: Crawler; readonly leaf: Leaf }
  | { readonly type: 'done'; readonly who: Crawler }
  | { readonly type: 'bite'; readonly who: Crawler; readonly victim: Crawler };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'biss',
    min: 2,
    text: (name, n) => `${name} knabbert ${n}× fremde Raupen an.`,
  },
  {
    kind: 'top',
    stat: 'falsch',
    min: 2,
    text: (name, n) => `${name} frisst ${n}× das falsche Blatt.`,
  },
  { kind: 'top', stat: 'folge', min: 1, text: (name) => `${name} hat die Farben im Kopf.` },
];

export class RaupenLogic extends MatchRules<'biss' | 'falsch' | 'folge'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly crawlers: Crawler[];
  readonly leaves: Leaf[];
  sequence: number[] = [];
  round = -1;
  showing = false;
  winner: Slot | null = null;
  private nextAt = 0.4;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.crawlers = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 3.4;
      return {
        ...{ slot, ...createWalker(x, -3), tail: [], step: 0 },
        ...{ busyUntil: 0, biteAt: 0, safeUntil: 0 },
      };
    });
    for (const crawler of this.crawlers) this.fitTail(crawler);
    // Versetztes Raster: überall ist etwas in der Nähe, nichts liegt übereinander.
    this.leaves = Array.from({ length: R.leaves }, (_, id) => {
      const row = id < 5 ? 0 : id < 9 ? 1 : 2;
      const [from, count] = [[0, 5] as const, [5, 4] as const, [9, 4] as const][row] ?? [0, 5];
      const wobble = () => (rng.next() - 0.5) * 0.8;
      const x = ((id - from + 0.5) / count - 0.5) * 13.4 + wobble();
      const leaf = { id, x, z: (row - 1) * 2.7 + 0.3 + wobble() * 0.7 };
      return { ...leaf, ...this.color(id % R.kinds, 0), grownAt: 0 };
    });
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  crawler(slot: Slot): Crawler | undefined {
    return this.crawlers.find((crawler) => crawler.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const crawler = this.crawler(slot);
    if (crawler) setWalkerStick(crawler, x, y);
  }

  /** Wie weit ein Blatt schon in seiner nächsten Farbe ist (0–1). */
  turning(leaf: Leaf): number {
    return Math.min(1, Math.max(0, 1 - (leaf.turnAt - this.clock.time) / R.turnS));
  }

  grown(leaf: Leaf): boolean {
    return this.clock.time >= leaf.grownAt;
  }

  /** A: das nächste Blatt fressen, sonst ein fremdes Ende in Reichweite. */
  eat(slot: Slot): RaupenEvent | null {
    const who = this.crawler(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.busyUntil) return null;
    const leaf = this.showing
      ? null
      : nearestWithin(this.leaves, who, R.reach, (entry) => this.grown(entry));
    if (leaf) return this.chew(who, leaf, now);
    const victim = this.tailNear(who);
    if (victim && now >= who.biteAt) {
      who.busyUntil = now + R.chewS;
      who.biteAt = now + R.biteWaitS;
      victim.safeUntil = now + R.safeS;
      this.grow(victim, -1);
      this.tally.count(slot, 'biss');
      return { type: 'bite', who, victim };
    }
    who.busyUntil = now + R.missS;
    return { type: 'miss', who };
  }

  /** Raupe, deren Ende in Reichweite liegt und noch etwas zu verlieren hat. */
  tailNear(who: Crawler): Crawler | null {
    const now = this.clock.time;
    const near = this.crawlers.find((other) => {
      const end = other.tail.at(-1);
      if (other === who || !end || now < other.safeUntil) return false;
      return this.board.get(other.slot) > 0 && distance(who, end) < R.reach;
    });
    return near ?? null;
  }

  private chew(who: Crawler, leaf: Leaf, now: number): RaupenEvent {
    const eaten = { ...leaf };
    const right = leaf.kind === this.sequence[who.step];
    who.busyUntil = now + R.chewS;
    leaf.grownAt = now + R.regrowS;
    Object.assign(leaf, this.color(this.freshKind(leaf), leaf.grownAt));
    this.grow(who, right ? 1 : -1);
    if (right) who.step++;
    else this.tally.count(who.slot, 'falsch');
    return { type: right ? 'right' : 'wrong', who, leaf: eaten };
  }

  step(dt: number): RaupenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: RaupenEvent[] = [];
    if (now >= this.nextAt) events.push(this.turnPage(now));
    for (const who of this.crawlers) {
      if (who.step >= R.length && !this.showing) {
        // Folge geschafft: ein Glied dazu, die anderen haben nur noch kurz Zeit.
        who.step = 0;
        this.tally.count(who.slot, 'folge');
        this.grow(who, 1);
        this.nextAt = Math.min(this.nextAt, now + R.restS);
        events.push({ type: 'done', who });
      }
    }
    for (const leaf of this.leaves) {
      if (now < leaf.turnAt) continue;
      Object.assign(leaf, { ...this.color(leaf.next, now) });
    }
    for (const who of this.crawlers) {
      const chews = now < who.busyUntil;
      stepWalker(who, chews ? dt * 0.35 : dt, now, WALK, FIELD);
    }
    resolveBumps(this.crawlers, now, BUMP, FIELD);
    for (const who of this.crawlers) this.follow(who);
    return events;
  }

  private turnPage(now: number): RaupenEvent {
    this.showing = !this.showing;
    if (!this.showing) {
      this.nextAt = now + R.feedS;
      return { type: 'hide' };
    }
    this.round++;
    this.nextAt = now + R.showS;
    const kinds = Array.from({ length: R.kinds }, (_, kind) => kind);
    this.sequence = drawSequence(kinds, R.length, this.rng);
    for (const who of this.crawlers) who.step = 0;
    return { type: 'show' };
  }

  private grow(who: Crawler, by: number): void {
    const score = this.board.add(who.slot, by);
    this.fitTail(who);
    if (score >= R.goal) this.winner ??= who.slot;
  }

  /** Eine Raupe hat immer zwei Glieder, dazu eines je Punkt. */
  private fitTail(who: Crawler): void {
    const count = 2 + this.board.get(who.slot);
    who.tail.length = Math.min(who.tail.length, count);
    while (who.tail.length < count) {
      const end = who.tail.at(-1) ?? who;
      who.tail.push({ x: end.x, z: end.z - 0.01 });
    }
  }

  private follow(who: Crawler): void {
    let ahead: { x: number; z: number } = who;
    for (const part of who.tail) {
      const gap = distance(ahead, part);
      if (gap > R.link) {
        part.x = ahead.x + ((part.x - ahead.x) / gap) * R.link;
        part.z = ahead.z + ((part.z - ahead.z) / gap) * R.link;
      }
      ahead = part;
    }
  }

  private color(kind: number, now: number) {
    const [min, max] = R.leafS;
    const next = (kind + 1 + Math.floor(this.rng.next() * (R.kinds - 1))) % R.kinds;
    return { kind, next, turnAt: now + min + this.rng.next() * (max - min) };
  }

  /** Nachwachsen in der Farbe, die es gerade am seltensten gibt. */
  private freshKind(leaf: Leaf): number {
    const counts = Array.from({ length: R.kinds }, () => 0);
    for (const other of this.leaves) {
      if (other !== leaf) counts[other.kind] = (counts[other.kind] ?? 0) + 1;
    }
    return counts.indexOf(Math.min(...counts));
  }
}
