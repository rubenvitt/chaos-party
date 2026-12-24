/**
 * Logik von Spuren im Schnee (rein, MG-092): Jede Bahn hat ihren eigenen Weg aus Reihen mit drei
 * Tritten. An jeder Hütte sieht man die Spuren bis zur nächsten, dann schneien sie Reihe für Reihe
 * zu. Der Stick zeigt auf den nächsten Tritt, auch schon im Flug; vor dem nächsten Hüpfer muss er
 * zurück zur Mitte oder in eine andere Richtung.
 */
import {
  drawSequence,
  gapToLead,
  RaceRules,
  type HighlightRule,
  type Racer,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Tread = -1 | 0 | 1;
const TREADS: readonly Tread[] = [-1, 0, 1];

export const SPUREN_RULES = {
  /** Reihen je Stück von Hütte zu Hütte. */
  parts: [4, 5, 6, 7, 8],
  hopS: 0.46,
  stuckS: 1.5,
  /** Ankunft an der Hütte bis die erste Reihe zuschneit, dann je Reihe weiter. */
  coverS: 1.9,
  coverRowS: 0.22,
  /** Abzug für den alleinigen Ersten und für alle, die eine Böe trifft. */
  leaderS: 0.9,
  gustS: 0.7,
  /** Wer zurückliegt, sieht die Spuren je Reihe Rückstand länger. */
  helpRowS: 0.25,
  helpS: 2.4,
  /** … und kommt je Reihe Rückstand schneller aus einem Loch. */
  freeRowS: 0.08,
  stuckMinS: 0.9,
  /** Schlitten an der Hütte für den Letzten: so viele Reihen höchstens, so lange (s). */
  sledRows: 3,
  sledS: 0.7,
  /** Ab hier zählt der Ausschlag, darunter ist der Stick wieder bereit. */
  stickOn: 0.55,
  stickOff: 0.3,
} as const;
const R = SPUREN_RULES;
export const COURSE: number = R.parts.reduce((sum, rows) => sum + rows, 0);

/** Reihen, hinter denen eine Hütte steht (0 = Start). */
export const HUTS: readonly number[] = R.parts.reduce<number[]>(
  (huts, rows) => [...huts, (huts.at(-1) ?? 0) + rows],
  [0],
);

export interface Hiker extends Racer {
  /** Geschaffte Reihen. */
  distance: number;
  readonly path: readonly Tread[];
  /** Tritt, auf dem man steht. */
  tread: Tread;
  /** Reihen dieses Stücks: ab wann zugeschneit. */
  coverAt: number;
  readonly holes: Set<Tread>;
  hopUntil: number;
  stuckUntil: number;
  gustUntil: number;
  /** Bis dahin auf dem Schlitten. */
  sledUntil: number;
  clean: boolean;
  /** Zuletzt ausgeführte Richtung; `null` = Stick ist bereit. */
  held: Tread | null;
  /** Im Flug schon gewählter nächster Tritt. */
  queued: Tread | null;
}

export interface SpurenEvent {
  readonly type: 'hop' | 'stuck' | 'hut' | 'gust' | 'sled' | 'finish';
  readonly slot: Slot;
}

/** Stick → Tritt: links, geradeaus, rechts; nach unten oder in der Mitte = keiner. */
export function treadOf(x: number, y: number): Tread | null {
  if (Math.hypot(x, y) < R.stickOn || y < -0.5) return null;
  return Math.abs(x) < 0.42 ? 0 : x < 0 ? -1 : 1;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'sauber',
    min: 2,
    text: (name, n) => `${name} schafft ${n} Stücke fehlerlos.`,
  },
  { kind: 'top', stat: 'loch', min: 3, text: (name, n) => `${name} steckt ${n}× im Tiefschnee.` },
];

export class SpurenLogic extends RaceRules<'sauber' | 'loch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = COURSE;
  readonly hikers: Hiker[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.hikers = slots.map((slot) => ({
      ...{ slot, distance: 0, path: drawSequence(TREADS, COURSE, rng, 2), tread: 0 },
      ...{ coverAt: R.coverS, holes: new Set<Tread>(), hopUntil: 0, stuckUntil: 0 },
      ...{ gustUntil: 0, sledUntil: 0, clean: true, held: null, queued: null },
    }));
  }

  hiker(slot: Slot): Hiker | undefined {
    return this.hikers.find((hiker) => hiker.slot === slot);
  }

  /** Letzte Hütte, an der dieser Platz vorbei ist, und die nächste. */
  static partOf(distance: number): { readonly from: number; readonly to: number } {
    const next = HUTS.findIndex((hut) => hut > distance);
    if (next < 0) return { from: HUTS.at(-2) ?? 0, to: COURSE };
    return { from: HUTS[next - 1] ?? 0, to: HUTS[next] ?? COURSE };
  }

  /** Wie weit eine Reihe zugeschneit ist: 0 = Spur frei, 1 = weg. */
  cover(hiker: Hiker, row: number): number {
    const { from, to } = SpurenLogic.partOf(hiker.distance);
    if (row < hiker.distance) return 0;
    if (row >= to) return 1;
    const at = hiker.coverAt + (row - from) * R.coverRowS;
    return Math.min(1, Math.max(0, (this.clock.time - at) / 0.35 + 1));
  }

  isStuck(hiker: Hiker): boolean {
    return this.clock.time < hiker.stuckUntil;
  }

  setStick(slot: Slot, x: number, y: number): SpurenEvent[] {
    const hiker = this.hiker(slot);
    if (!hiker || this.finished) return [];
    if (Math.hypot(x, y) < R.stickOff) hiker.held = null;
    const tread = treadOf(x, y);
    const now = this.clock.time;
    if (tread === null || tread === hiker.held) return [];
    if (now < hiker.stuckUntil) return [];
    hiker.held = tread;
    if (now < hiker.hopUntil) {
      hiker.queued = tread;
      return [];
    }
    return [this.hop(hiker, tread, now)];
  }

  private hop(hiker: Hiker, tread: Tread, now: number): SpurenEvent {
    const { slot } = hiker;
    hiker.tread = tread;
    if (tread !== hiker.path[hiker.distance]) {
      hiker.holes.add(tread);
      const free = gapToLead(hiker, this.hikers) * R.freeRowS;
      hiker.stuckUntil = now + Math.max(R.stuckMinS, R.stuckS - free);
      hiker.clean = false;
      this.tally.count(slot, 'loch');
      return { type: 'stuck', slot };
    }
    hiker.distance++;
    hiker.holes.clear();
    hiker.hopUntil = now + R.hopS;
    return { type: 'hop', slot };
  }

  step(dt: number): SpurenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: SpurenEvent[] = [];
    for (const hiker of this.hikers) {
      // Alles Weitere erst beim Landen, und je Hüpfer nur einmal.
      if (now < hiker.hopUntil || now - dt >= hiker.hopUntil || hiker.distance === 0) continue;
      const { queued } = hiker;
      hiker.queued = null;
      if (HUTS.includes(hiker.distance)) events.push(...this.arrive(hiker, now));
      else if (queued !== null) events.push(this.hop(hiker, queued, now));
    }
    const winner = this.settle(this.hikers);
    if (winner) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private arrive(hiker: Hiker, now: number): SpurenEvent[] {
    const { slot } = hiker;
    const alone = this.hikers.every((other) => other === hiker || other.distance < hiker.distance);
    const help = Math.min(R.helpS, gapToLead(hiker, this.hikers) * R.helpRowS);
    hiker.coverAt = now + R.coverS + help - (alone ? R.leaderS : 0);
    const events: SpurenEvent[] = [{ type: 'hut', slot }];
    if (hiker.clean) {
      this.tally.count(slot, 'sauber');
      for (const other of this.hikers) {
        // Die Böe trifft, wer mithält; wer weit hinten liegt, bleibt verschont.
        if (other === hiker || gapToLead(other, this.hikers) > 6) continue;
        other.coverAt -= R.gustS;
        other.gustUntil = now + 0.8;
        events.push({ type: 'gust', slot: other.slot });
      }
    }
    hiker.clean = true;
    const ahead = this.hikers.filter((other) => other !== hiker).map(({ distance }) => distance);
    const gap = Math.min(...ahead) - hiker.distance;
    // Mit einem Schlitten holt der Letzte auf, überholt aber niemanden.
    if (gap >= 2 && Number.isFinite(gap)) {
      hiker.distance += Math.min(gap, R.sledRows);
      hiker.sledUntil = hiker.hopUntil = now + R.sledS;
      hiker.coverAt += R.sledS;
      events.push({ type: 'sled', slot });
    }
    return events;
  }
}
