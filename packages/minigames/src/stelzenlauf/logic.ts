/**
 * Logik des Stelzenlaufs (rein, MG-079): A setzt die linke Stelze, B die rechte. Jeder Schritt
 * schiebt zur Gegenseite. Lang wird ein Schritt nur, wenn man fast gerade steht und sich Zeit
 * lässt. Schräge Stege und Matsch bringen den Takt durcheinander.
 */
import {
  MatchRules,
  stepLean,
  type HighlightRule,
  type LeanState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const STELZEN_RULES = {
  course: 60,
  lean: { pull: 2.6, damping: 1 },
  /** Schub eines Schritts zur Gegenseite. */
  kick: 0.9,
  /** Ein Schritt nach dieser Pause ist voll lang; darunter wird er kürzer und wackliger. */
  keep: 0.1,
  calmS: 0.5,
  restS: 0.17,
  stride: 1.3,
  /** So viel Länge kostet volle Schieflage. */
  skew: 0.85,
  mud: 0.5,
  slope: 0.8,
  fallS: 2,
  graceS: 0.6,
} as const;

export type Ground = 'wiese' | 'matsch' | 'links' | 'rechts';

export interface Stretch {
  readonly from: number;
  readonly to: number;
  readonly ground: Ground;
}

export interface Stilter extends LeanState {
  readonly slot: Slot;
  distance: number;
  /** Zuletzt gesetzte Stelze: −1 links, 1 rechts, 0 noch keine. */
  leg: -1 | 0 | 1;
  stepAt: number;
  downUntil: number;
}

export type StelzenEvent =
  | { readonly type: 'step'; readonly slot: Slot; readonly length: number; readonly mud: boolean }
  | { readonly type: 'fall' | 'up' | 'finish'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'riese', min: 8, text: (n, c) => `${n} macht ${c} Riesenschritte.` },
  { kind: 'top', stat: 'sturz', min: 3, text: (n, c) => `${n} fällt ${c}× von den Stelzen.` },
];

/** Strecke: Wiese, dazwischen Matsch und schräge Stege, für alle dieselbe. */
export function layCourse(rng: MinigameRng): Stretch[] {
  const course: Stretch[] = [];
  const kinds: Ground[] = ['matsch', 'links', 'rechts'];
  let at = 5;
  let last: Ground = 'wiese';
  while (at < STELZEN_RULES.course - 5) {
    const ground = rng.pick(kinds.filter((kind) => kind !== last));
    const to = Math.min(STELZEN_RULES.course - 2, at + 5.5 + rng.next() * 2.5);
    course.push({ from: at, to, ground });
    at = to + 1.5 + rng.next() * 2;
    last = ground;
  }
  return course;
}

export class StelzenLogic extends MatchRules<'riese' | 'sturz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course: readonly Stretch[];
  readonly stilters: Stilter[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.course = layCourse(rng);
    this.stilters = slots.map((slot) => ({
      slot,
      ...{ lean: 0, rate: 0, distance: 0, stepAt: -9, downUntil: 0 },
      leg: 0,
    }));
  }

  override get finished(): boolean {
    return super.finished || this.stilters.some((who) => who.distance >= STELZEN_RULES.course);
  }

  stilter(slot: Slot): Stilter | undefined {
    return this.stilters.find((who) => who.slot === slot);
  }

  ground(distance: number): Ground {
    return this.course.find(({ from, to }) => distance >= from && distance < to)?.ground ?? 'wiese';
  }

  down({ downUntil }: Stilter): boolean {
    return this.clock.time < downUntil;
  }

  tread(slot: Slot, leg: -1 | 1): StelzenEvent | null {
    const who = this.stilter(slot);
    const now = this.clock.time;
    if (!who || this.finished || this.down(who) || now - who.stepAt < STELZEN_RULES.restS)
      return null;
    const R = STELZEN_RULES;
    const calm = Math.min(1, (now - who.stepAt) / R.calmS);
    const mud = this.ground(who.distance) === 'matsch';
    // Zweimal dieselbe Stelze fängt ab, bringt aber kaum voran.
    const again = who.leg === leg ? 0.35 : 1;
    const size = calm * calm * (1 - Math.abs(who.lean) * R.skew) * again * (mud ? R.mud : 1);
    const length = R.stride * size;
    who.distance = Math.min(R.course, who.distance + length);
    // Die Stelze fängt den Schwung ab und stößt zur Gegenseite; der erste Schritt nur halb.
    const kick =
      R.kick * (1.5 - 0.5 * calm) * (who.leg === 0 ? 0.5 : 1) * (0.7 + this.rng.next() * 0.6);
    who.rate = who.rate * R.keep - leg * kick;
    who.leg = leg;
    who.stepAt = now;
    if (size > 0.85) this.tally.count(slot, 'riese');
    this.board.set(slot, Math.floor(who.distance));
    if (who.distance >= R.course) return { type: 'finish', slot };
    return { type: 'step', slot, length, mud };
  }

  step(dt: number): StelzenEvent[] {
    if (this.finished) return [];
    const events: StelzenEvent[] = [];
    this.clock.tick(dt);
    for (const who of this.stilters) this.sway(who, dt, events);
    return events;
  }

  private sway(who: Stilter, dt: number, events: StelzenEvent[]): void {
    const R = STELZEN_RULES;
    const now = this.clock.time;
    if (who.downUntil > 0) {
      if (now < who.downUntil) return;
      Object.assign(who, { downUntil: 0, lean: 0, rate: 0, leg: 0, stepAt: now - R.calmS });
      events.push({ type: 'up', slot: who.slot });
    }
    // Vor dem ersten Schritt steht man sicher.
    if (who.leg === 0) return;
    const ground = this.ground(who.distance);
    const push = ground === 'links' ? -R.slope : ground === 'rechts' ? R.slope : 0;
    if (!stepLean(who, push, dt, R.lean)) return;
    who.downUntil = now + R.fallS;
    this.tally.count(who.slot, 'sturz');
    events.push({ type: 'fall', slot: who.slot });
  }
}
