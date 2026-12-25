/**
 * Logik von Spinnennetz (rein, MG-126): Die Ebene steht senkrecht, `z` ist die Höhe über der Mitte.
 * A an einem Knoten merkt ihn sich, A am zweiten spannt den Faden. Ein neuer Faden zerschneidet
 * kreuzende fremde; mehr als vier eigene gibt es nicht (der älteste fällt). Fliegen kündigen ihre
 * gerade Bahn an und kleben am ersten Faden, der sie kreuzt.
 */
import {
  MatchRules,
  arenaLayout,
  clampToBounds,
  distance,
  segmentsCross,
  type HighlightRule,
  type Point,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const NETZ_RULES = {
  halfX: 7,
  halfZ: 4,
  speed: 5.4,
  /** So nah muss die Spinne an einem Knoten sein. */
  grip: 0.95,
  maxThreads: 4,
  /** So viele Fliegen hält ein Faden aus. */
  strength: 3,
  flyFirstS: 2.5,
  flyEveryS: 1.15,
  flyWarnS: 1.5,
  flySpeed: 4.6,
  /** Jede wievielte Fliege eine Hummel ist, und was sie zählt. */
  bumbleEvery: 6,
  bumblePoints: 3,
} as const;

const { halfX, halfZ } = NETZ_RULES;
export const NETZ_ARENA = arenaLayout({ form: 'eckig', halfX, halfZ });

/** Knoten: Astgabeln am Rand und drei in der Mitte. */
export const KNOTS: readonly Point[] = [
  { x: -6.4, z: -3.2 },
  { x: -3.2, z: -3.7 },
  { x: 0, z: -3.4 },
  { x: 3.2, z: -3.7 },
  { x: 6.4, z: -3.2 },
  { x: 6.7, z: 0 },
  { x: 6.4, z: 3.2 },
  { x: 3.2, z: 3.7 },
  { x: 0, z: 3.4 },
  { x: -3.2, z: 3.7 },
  { x: -6.4, z: 3.2 },
  { x: -6.7, z: 0 },
  { x: -2.7, z: 0.3 },
  { x: 0, z: -0.4 },
  { x: 2.7, z: 0.3 },
];

export interface Spider {
  readonly slot: Slot;
  x: number;
  z: number;
  heading: number;
  stickX: number;
  stickY: number;
  /** Knoten, an dem der laufende Faden hängt. */
  from: number | null;
}

export interface Thread {
  readonly id: number;
  readonly slot: Slot;
  readonly a: number;
  readonly b: number;
  caught: number;
}

export interface Fly {
  readonly id: number;
  readonly from: Point;
  readonly to: Point;
  readonly startAt: number;
  readonly endAt: number;
  readonly bumble: boolean;
}

export type NetzEvent =
  | { type: 'anchor'; slot: Slot; knot: number }
  | { type: 'span'; thread: Thread; cut: readonly Thread[] }
  | { type: 'warn'; fly: Fly }
  | { type: 'caught'; fly: Fly; slot: Slot; at: Point; torn: boolean }
  | { type: 'miss' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'hummeln', text: (name, n) => `${name} fängt ${n}× eine dicke Hummel.` },
  { kind: 'top', stat: 'schnitte', min: 3, text: (name, n) => `${name} kappt ${n} fremde Fäden.` },
  { kind: 'top', stat: 'faeden', min: 5, text: (name, n) => `${name} spannt ${n} Fäden.` },
];

export class NetzLogic extends MatchRules<'hummeln' | 'schnitte' | 'faeden'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly spiders: Spider[];
  readonly threads: Thread[] = [];
  readonly flies: Fly[] = [];
  private nextFlyAt: number = NETZ_RULES.flyFirstS;
  private count = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.spiders = slots.map((slot, index) => {
      const x = (index % 2 === 0 ? -1 : 1) * 4.5;
      const z = (index < 2 ? 1 : -1) * 1.8;
      return { slot, x, z, heading: 0, stickX: 0, stickY: 0, from: null };
    });
  }

  spider(slot: Slot): Spider | undefined {
    return this.spiders.find((spider) => spider.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const spider = this.spider(slot);
    if (!spider) return;
    const scale = 1 / Math.max(1, Math.hypot(x, y));
    spider.stickX = x * scale;
    spider.stickY = y * scale;
  }

  /** Nächster Knoten in Reichweite einer Spinne. */
  knotAt(at: Point): number | null {
    const gaps = KNOTS.map((knot) => distance(knot, at));
    const best = gaps.indexOf(Math.min(...gaps));
    return (gaps[best] ?? Infinity) <= NETZ_RULES.grip ? best : null;
  }

  ends(thread: { readonly a: number; readonly b: number }): readonly [Point, Point] {
    const origin = { x: 0, z: 0 };
    return [KNOTS[thread.a] ?? origin, KNOTS[thread.b] ?? origin];
  }

  /** A: Faden anheften oder spannen. */
  spin(slot: Slot): NetzEvent | null {
    const spider = this.spider(slot);
    if (!spider || this.finished) return null;
    const knot = this.knotAt(spider);
    if (knot === null || knot === spider.from) return { type: 'miss' };
    if (spider.from === null) {
      spider.from = knot;
      return { type: 'anchor', slot, knot };
    }
    const thread: Thread = { id: ++this.count, slot, a: spider.from, b: knot, caught: 0 };
    spider.from = null;
    const [p, q] = this.ends(thread);
    const cut = this.threads.filter((other) => {
      if (other.slot === slot) return false;
      const same = [other.a, other.b].includes(thread.a) && [other.a, other.b].includes(thread.b);
      return same || segmentsCross(p, q, ...this.ends(other));
    });
    for (const other of cut) this.drop(other);
    const own = this.threads.filter((other) => other.slot === slot);
    if (own[0] && own.length >= NETZ_RULES.maxThreads) this.drop(own[0]);
    this.threads.push(thread);
    this.tally.count(slot, 'faeden');
    this.tally.count(slot, 'schnitte', cut.length);
    return { type: 'span', thread, cut };
  }

  private drop(thread: Thread): void {
    const index = this.threads.indexOf(thread);
    if (index >= 0) this.threads.splice(index, 1);
  }

  /** Wo eine Fliege zur Zeit `time` ist (vor dem Abflug am Anfang ihrer Bahn). */
  flyAt(fly: Fly, time: number): { x: number; z: number } {
    const t = Math.max(0, Math.min(1, (time - fly.startAt) / (fly.endAt - fly.startAt)));
    return {
      x: fly.from.x + (fly.to.x - fly.from.x) * t,
      z: fly.from.z + (fly.to.z - fly.from.z) * t,
    };
  }

  step(dt: number): NetzEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: NetzEvent[] = [];
    for (const spider of this.spiders) {
      const { stickX, stickY } = spider;
      if (Math.hypot(stickX, stickY) > 0.15) spider.heading = Math.atan2(stickX, stickY);
      const step = NETZ_RULES.speed * dt;
      const to = clampToBounds(
        spider.x + stickX * step,
        spider.z + stickY * step,
        NETZ_ARENA.bounds,
      );
      ({ x: spider.x, z: spider.z } = to);
    }
    if (now >= this.nextFlyAt) {
      this.nextFlyAt += NETZ_RULES.flyEveryS;
      const fly = this.launch(now);
      if (fly.endAt < this.clock.limitS) {
        this.flies.push(fly);
        events.push({ type: 'warn', fly });
      }
    }
    for (const fly of [...this.flies]) {
      if (now < fly.startAt) continue;
      // Einen Hauch überlappend: Liegt der Faden genau am Schrittende, rutschte sie sonst durch.
      const before = this.flyAt(fly, now - dt * 1.01);
      const at = this.flyAt(fly, now);
      const thread = this.threads.find((candidate) =>
        segmentsCross(before, at, ...this.ends(candidate)),
      );
      if (!thread && now < fly.endAt) continue;
      this.flies.splice(this.flies.indexOf(fly), 1);
      if (!thread) continue;
      const { slot } = thread;
      thread.caught++;
      const torn = fly.bumble || thread.caught >= NETZ_RULES.strength;
      if (torn) this.drop(thread);
      this.board.add(slot, fly.bumble ? NETZ_RULES.bumblePoints : 1);
      if (fly.bumble) this.tally.count(slot, 'hummeln');
      events.push({ type: 'caught', fly, slot, at, torn });
    }
    return events;
  }

  /** Neue Fliege: von einer Seite zur anderen, mal steigend, mal fallend. */
  private launch(now: number): Fly {
    const side = this.rng.next() < 0.5 ? -1 : 1;
    const height = () => (this.rng.next() * 2 - 1) * (halfZ - 0.9);
    const from = { x: side * (halfX + 1.2), z: height() };
    const to = { x: -side * (halfX + 1.2), z: height() };
    const id = ++this.count;
    const startAt = now + NETZ_RULES.flyWarnS;
    const bumble = this.rng.next() < 1 / NETZ_RULES.bumbleEvery;
    const speed = NETZ_RULES.flySpeed * (bumble ? 0.75 : 1);
    return { id, from, to, startAt, endAt: startAt + distance(from, to) / speed, bumble };
  }
}
