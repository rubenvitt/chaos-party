/**
 * Logik vom Taktstock-Kanon (rein, MG-168): Der Dirigent zeigt auf jeden Schlag eine Richtung, das
 * Orchester spielt sie einen Schlag später nach, im zweiten Teil zwei Schläge später. Bis zum
 * Schlag darf er antäuschen. Ein Schlag ohne Zeichen schenkt dem Orchester Punkte.
 */
import { SoloRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BATON_RULES = {
  /** Schlagabstand am Anfang und am Ende. */
  beatS: [1.25, 0.95],
  firstS: 1.6,
  /** Ab diesem Anteil der Spielzeit spielt das Orchester zwei Schläge später. */
  canonAt: 0.4,
  /** So lange nach dem Schlag gilt die Eingabe des Orchesters noch. */
  graceS: 0.14,
  deadzone: 0.5,
  /** Umschwenken so kurz vor dem Schlag gilt als Finte (nur für Anzeige und Bots). */
  feintS: 0.45,
  right: 1,
  /** Punkte des Dirigenten je Patzer gegen eine, zwei, drei Personen. */
  wrong: [3, 3, 3],
  gift: 1,
} as const;

/** Oben, rechts, unten, links. */
export const DIRECTIONS = [
  { x: 0, y: 1 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: -1, y: 0 },
] as const;

export interface Musician {
  readonly slot: Slot;
  /** Richtung des Sticks jetzt (`null` = Mitte). */
  dir: number | null;
  /** Ergebnis des letzten Schlags. */
  last: 'gut' | 'patzer' | null;
  lastAt: number;
  streak: number;
}

export type BatonEvent =
  | { readonly type: 'beat'; readonly dir: number | null }
  | { readonly type: 'right' | 'wrong' | 'gift'; readonly who: Musician; readonly points: number }
  | { readonly type: 'canon' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'serie',
    min: 5,
    text: (name, n) => `${name} spielt ${n} Schläge am Stück richtig.`,
  },
  { kind: 'top', stat: 'patzer', min: 5, text: (name, n) => `${name} verspielt sich ${n}×.` },
  {
    kind: 'top',
    stat: 'reingelegt',
    min: 8,
    text: (name, n) => `${name} bringt ${n}× alle aus dem Takt.`,
  },
];

/** Stick → Richtung 0–3 oder `null` in der Mitte. */
export function directionOf(x: number, y: number): number | null {
  if (Math.hypot(x, y) < BATON_RULES.deadzone) return null;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 1 : 3;
  return y > 0 ? 0 : 2;
}

export class BatonLogic extends SoloRules<'serie' | 'patzer' | 'reingelegt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly conductor = { dir: null as number | null };
  readonly musicians: readonly Musician[];
  /** Gezeigte Richtungen je Schlag. */
  readonly score: (number | null)[] = [];
  /** Hat der Dirigent vor dem letzten Schlag noch umgeschwenkt? */
  feinted = false;
  private swungAt = -9;
  nextBeatAt: number = BATON_RULES.firstS;
  lastBeatAt = 0;
  private judgeAt = Infinity;
  /** Schläge Abstand zwischen Dirigent und Orchester. */
  lag = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    this.musicians = this.rest.map((slot) => {
      return { slot, dir: null, last: null, lastAt: -9, streak: 0 };
    });
  }

  musician(slot: Slot): Musician | undefined {
    return this.musicians.find((entry) => entry.slot === slot);
  }

  /** Was das Orchester beim nächsten Schlag spielen soll (`undefined` = noch nichts). */
  get due(): number | null | undefined {
    return this.score[this.score.length - this.lag];
  }

  get beatS(): number {
    const [slow, fast] = BATON_RULES.beatS;
    return slow + (fast - slow) * this.clock.progress;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const dir = directionOf(x, y);
    const who = slot === this.solo ? this.conductor : this.musician(slot);
    if (who === this.conductor && who.dir !== null && who.dir !== dir)
      this.swungAt = this.clock.time;
    if (who) who.dir = dir;
    return null;
  }

  step(dt: number): BatonEvent[] {
    if (this.finished) return [];
    const events: BatonEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.judgeAt) this.judge(events);
    if (now >= this.nextBeatAt) {
      this.feinted = now - this.swungAt < BATON_RULES.feintS;
      this.lastBeatAt = now;
      this.score.push(this.conductor.dir);
      events.push({ type: 'beat', dir: this.conductor.dir });
      this.judgeAt = now + BATON_RULES.graceS;
      this.nextBeatAt = now + this.beatS;
    }
    return events;
  }

  private judge(events: BatonEvent[]): void {
    this.judgeAt = Infinity;
    // Der gerade gezeigte Schlag steht schon am Ende der Partitur.
    const wanted = this.score[this.score.length - 1 - this.lag];
    if (wanted !== undefined) for (const who of this.musicians) this.mark(who, wanted, events);
    if (this.lag === 1 && this.clock.progress > BATON_RULES.canonAt) {
      this.lag = 2;
      events.push({ type: 'canon' });
    }
  }

  private mark(who: Musician, wanted: number | null, events: BatonEvent[]): void {
    who.lastAt = this.clock.time;
    if (wanted === null || who.dir === wanted) {
      const points = wanted === null ? BATON_RULES.gift : BATON_RULES.right;
      who.last = 'gut';
      if (wanted !== null) this.tally.peak(who.slot, 'serie', ++who.streak);
      this.board.add(who.slot, points);
      events.push({ type: wanted === null ? 'gift' : 'right', who, points });
      return;
    }
    const points = this.perRival(BATON_RULES.wrong);
    who.last = 'patzer';
    who.streak = 0;
    this.board.add(this.solo, points);
    this.tally.count(who.slot, 'patzer');
    this.tally.count(this.solo, 'reingelegt');
    events.push({ type: 'wrong', who, points });
  }
}
