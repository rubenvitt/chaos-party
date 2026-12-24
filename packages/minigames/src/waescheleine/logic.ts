/**
 * Logik von Wäscheleine im Wind (rein, MG-035): Alle Leinen laufen gleich schnell. Die Wäsche hat
 * feste Plätze auf der Leine; wann ein Stück unter der Klammer ist, bestimmt allein der Wind, der
 * in Abschnitten dreht. Bewertet wird die Zeit bis zum Durchgang, nicht der Abstand.
 */
import {
  LagTrim,
  MatchRules,
  gradeOf,
  missedAfter,
  type Grade,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const LEINE_RULES = {
  /** Leinentempo (Meter je s) am Anfang und am Ende, mal Wind. */
  slow: 2.6,
  fast: 4.2,
  /** Windstärken als Faktor auf das Tempo. */
  winds: [0.6, 1, 1.5],
  gustS: [1.6, 3],
  /** Abstand der Stücke auf der Leine (m). */
  gapM: [3.2, 5.6],
  firstM: 6.5,
  /** So weit vor der Klammer sieht man ein Stück kommen (m). */
  sightM: 5.4,
  worth: { socke: 1, hemd: 2, laken: 8 },
  /** Nach einem Griff ins Leere ist die Klammer so lange zu. */
  emptyS: 0.45,
} as const;

export type Kind = keyof typeof LEINE_RULES.worth;

export interface Piece {
  readonly id: number;
  readonly kind: Kind;
  /** Platz auf der Leine (m). */
  readonly at: number;
  /** Zeit des Durchgangs (s), steht fest, sobald er war. */
  passedAt: number | null;
}

export interface Peg {
  readonly slot: Slot;
  /** Geklammerte Stücke in der Reihenfolge des Fangs. */
  readonly caught: { readonly id: number; readonly kind: Kind }[];
  closedUntil: number;
  snapAt: number;
}

export type LeineEvent =
  | { readonly type: 'gust'; readonly wind: number }
  | { readonly type: 'clip'; readonly slot: Slot; readonly grade: Grade; readonly piece: Piece }
  | { readonly type: 'empty'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'laken', min: 3, text: (name, n) => `${name} rettet ${n} Laken.` },
  { kind: 'top', stat: 'perfect', min: 8, text: (name, n) => `${name} klammert ${n}× genau.` },
  { kind: 'top', stat: 'empty', min: 4, text: (name) => `${name} klammert am liebsten Luft.` },
];

export class LeineLogic extends MatchRules<'laken' | 'perfect' | 'empty'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pegs: Peg[];
  readonly lag = new LagTrim();
  pieces: Piece[] = [];
  /** So weit ist die Leine gelaufen (m). */
  travelled = 0;
  wind = 1;
  private gustEnd = 4;
  private serial = 0;
  private nextAt: number = LEINE_RULES.firstM;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.pegs = slots.map((slot) => ({ slot, caught: [], closedUntil: 0, snapAt: -1 }));
    this.hang();
  }

  peg(slot: Slot): Peg | undefined {
    return this.pegs.find((peg) => peg.slot === slot);
  }

  /** Aktuelles Tempo der Leinen (m/s). */
  get speed(): number {
    const { slow, fast } = LEINE_RULES;
    return (slow + (fast - slow) * this.clock.progress) * this.wind;
  }

  /** Voraussichtlicher (oder gemessener) Durchgang eines Stücks beim jetzigen Wind. */
  passAt(piece: Piece): number {
    return piece.passedAt ?? this.clock.time + (piece.at - this.travelled) / this.speed;
  }

  has(peg: Peg, piece: Piece): boolean {
    return peg.caught.some((entry) => entry.id === piece.id);
  }

  clip(slot: Slot): LeineEvent | null {
    const peg = this.peg(slot);
    const now = this.clock.time;
    if (!peg || this.finished || now < peg.closedUntil) return null;
    peg.snapAt = now;
    const off = (piece: Piece) => Math.abs(this.lag.offset(slot, now, this.passAt(piece)));
    const piece = this.pieces
      .filter((entry) => !this.has(peg, entry))
      .sort((a, b) => off(a) - off(b))[0];
    const grade = piece ? gradeOf(off(piece)) : null;
    if (piece) this.lag.learn(slot, now, this.passAt(piece));
    if (!piece || !grade) {
      peg.closedUntil = now + LEINE_RULES.emptyS;
      this.tally.count(slot, 'empty');
      return { type: 'empty', slot };
    }
    peg.caught.push({ id: piece.id, kind: piece.kind });
    this.board.add(slot, LEINE_RULES.worth[piece.kind] + (grade === 'perfect' ? 1 : 0));
    if (grade === 'perfect') this.tally.count(slot, 'perfect');
    if (piece.kind === 'laken') this.tally.count(slot, 'laken');
    return { type: 'clip', slot, grade, piece };
  }

  step(dt: number): LeineEvent[] {
    if (this.finished) return [];
    const events: LeineEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.gustEnd) {
      const { winds, gustS } = LEINE_RULES;
      const others = winds.filter((wind) => wind !== this.wind);
      this.wind = others[Math.floor(this.rng.next() * others.length)] ?? 1;
      this.gustEnd = now + gustS[0] + this.rng.next() * (gustS[1] - gustS[0]);
      events.push({ type: 'gust', wind: this.wind });
    }
    this.travelled += this.speed * dt;
    for (const piece of this.pieces) {
      if (piece.passedAt === null && piece.at <= this.travelled) piece.passedAt = now;
    }
    this.pieces = this.pieces.filter((piece) => now <= missedAfter(piece.passedAt ?? now));
    this.hang();
    return events;
  }

  /** Neue Wäsche ans Leinenende, solange Platz im Blickfeld ist. */
  private hang(): void {
    const { sightM, gapM } = LEINE_RULES;
    while (this.nextAt < this.travelled + sightM + 1.5) {
      const roll = this.rng.next();
      const kind: Kind = roll < 0.5 ? 'socke' : roll < 0.8 ? 'hemd' : 'laken';
      this.pieces.push({ id: this.serial++, kind, at: this.nextAt, passedAt: null });
      this.nextAt += gapM[0] + this.rng.next() * (gapM[1] - gapM[0]);
    }
  }
}
