/**
 * Logik von Arche zimmern (rein, MG-181): Im Deck springen Lecks auf. Jeder Hammerschlag bringt
 * einen Punkt, der letzte Nagel mehr. Kleine Lecks sind schnell zu, große lassen viel mehr Wasser
 * herein. Wer ins Leere hämmert, haut sich auf den Daumen.
 */
import {
  CoopRules,
  type PerCrew,
  createWalker,
  distance,
  isStunned,
  keepApart,
  nearestWithin,
  randomInBounds,
  setWalkerStick,
  stepWalker,
  strollRules,
  stunWalker,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ARK_RULES = {
  halfX: 6,
  halfZ: 2.7,
  body: 0.42,
  walk: 5.2,
  reach: 1.15,
  /** Kürzester Abstand zweier Schläge. */
  swingS: 0.15,
  /** Schläge, Bonus für den letzten Nagel und Wasser je Sekunde. */
  small: { hits: 2, bonus: 1, flow: 0.55 },
  big: { hits: 6, bonus: 3, flow: 2.1 },
  bigShare: 0.36,
  /** Sekunden je neuem Leck, am Anfang und am Ende (zu zweit, dritt, viert). */
  every: [
    [1.75, 1.15],
    [1.34, 0.9],
    [1.12, 0.74],
  ] as PerCrew<readonly [number, number]>,
  maxLeaks: 9,
  spread: 1.7,
  /** Anteil des Wassers je Leck zu zweit, dritt, viert; die Pumpe schafft immer etwas weg. */
  share: [1, 0.8, 0.65],
  drain: 1.1,
  thumbS: 0.7,
  /** So lange nach einem fertigen Leck schadet ein Schlag ins Leere nicht. */
  graceS: 0.6,
} as const;

export interface Leak extends Point {
  readonly id: number;
  readonly big: boolean;
  readonly at: number;
  left: number;
}

export interface Shipwright extends WalkerState {
  readonly slot: Slot;
  swingAt: number;
  graceUntil: number;
}

export type ArkEvent =
  | { readonly type: 'leak' | 'sealed'; readonly leak: Leak }
  | { readonly type: 'nail' | 'thumb'; readonly who: Shipwright };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gross', min: 2, text: (name, n) => `${name} stopft ${n} große Lecks.` },
  { kind: 'top', stat: 'klein', min: 3, text: (name, n) => `${name} flickt ${n} kleine Lecks.` },
  { kind: 'top', stat: 'daumen', min: 2, text: (name, n) => `${name} trifft ${n}× den Daumen.` },
];

export class ArkLogic extends CoopRules<'gross' | 'klein' | 'daumen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Trocken';
  protected override readonly sinks = true;
  protected readonly goals = [
    [40, 65, 84],
    [40, 65, 84],
    [40, 65, 84],
  ] as const;
  readonly crew: readonly Shipwright[];
  readonly leaks: Leak[] = [];
  /** Wasser im Boot, 0 bis 100. */
  water = 0;
  private nextAt = 0.8;
  private nextId = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.crew = slots.map((slot, n) => ({
      ...{ slot, swingAt: -9, graceUntil: 1.5 },
      ...createWalker((n - (slots.length - 1) / 2) * 2.4, -0.6),
    }));
  }

  /** Wie trocken das Boot ist, in Prozent. */
  get shared(): number {
    return Math.max(0, 100 - Math.round(this.water));
  }

  worker(slot: Slot): Shipwright | undefined {
    return this.crew.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.worker(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): ArkEvent | null {
    const R = ARK_RULES;
    const now = this.clock.time;
    const who = this.worker(slot);
    if (!who || isStunned(who, now) || now < who.swingAt + R.swingS) return null;
    who.swingAt = now;
    const leak = nearestWithin(this.leaks, who, R.reach);
    if (!leak) {
      if (now < who.graceUntil) return null;
      stunWalker(who, now, R.thumbS);
      this.tally.count(slot, 'daumen');
      return { type: 'thumb', who };
    }
    who.graceUntil = now + R.graceS;
    leak.left--;
    this.board.add(slot, 1);
    if (leak.left > 0) return { type: 'nail', who };
    this.leaks.splice(this.leaks.indexOf(leak), 1);
    for (const near of this.crew)
      if (distance(near, leak) < R.reach * 1.3) near.graceUntil = now + R.graceS;
    this.board.add(slot, (leak.big ? R.big : R.small).bonus);
    this.tally.count(slot, leak.big ? 'gross' : 'klein');
    return { type: 'sealed', leak };
  }

  step(dt: number): ArkEvent[] {
    if (this.finished) return [];
    const R = ARK_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const deck = { kind: 'rect', halfX: R.halfX - 0.4, halfZ: R.halfZ - 0.4 } as const;
    for (const who of this.crew) stepWalker(who, dt, now, strollRules(R.walk), deck);
    keepApart(this.crew, R.body, deck);
    const flow = this.leaks.reduce((sum, { big }) => sum + (big ? R.big : R.small).flow, 0);
    const rate = flow * this.perCrew(R.share) - R.drain;
    this.water = Math.max(0, Math.min(100, this.water + rate * dt));
    if (now < this.nextAt) return [];
    const [slow, fast] = this.perCrew(R.every);
    this.nextAt = now + slow + (fast - slow) * this.clock.progress;
    const leak = this.spring(now);
    return leak ? [{ type: 'leak', leak }] : [];
  }

  private spring(now: number): Leak | null {
    const R = ARK_RULES;
    if (this.leaks.length >= R.maxLeaks || !this.clock.fitsBeforeEnd(2)) return null;
    const deck = { kind: 'rect', halfX: R.halfX, halfZ: R.halfZ } as const;
    for (let tries = 0; tries < 8; tries++) {
      const at = randomInBounds(() => this.rng.next(), deck, 0.75);
      if (this.leaks.some((leak) => distance(leak, at) < R.spread)) continue;
      const big = this.rng.next() < R.bigShare;
      const leak = { id: this.nextId++, ...at, big, at: now, left: (big ? R.big : R.small).hits };
      this.leaks.push(leak);
      return leak;
    }
    return null;
  }
}
