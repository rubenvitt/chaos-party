/**
 * Logik von Fundbüro (rein, MG-158): langes Regal, 6 Sorten mal 4 Farben, jedes Ding genau einmal.
 * Eine Kundin nennt erst ein Merkmal, auf Nachfrage das nächste (Sorte, Farbe, Regalbrett, in
 * zufälliger Reihenfolge). Je weniger man wusste, desto mehr zahlt sie.
 */
import {
  MatchRules,
  createAim,
  setAimStick,
  stepAim,
  type AimState,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FUND_RULES = {
  columns: 8,
  rows: 3,
  cell: 1.3,
  kinds: 6,
  colors: 4,
  handSpeed: 8.5,
  /** Trinkgeld bei 1, 2 oder 3 bekannten Merkmalen. */
  tips: [9, 6, 3],
  wrong: 1,
  /** Nach einem falschen Griff und bis die nächste Kundin da ist (s). */
  sulkS: 1.3,
  walkInS: 0.8,
  /** Der Hausmeister tauscht so oft zwei Spalten (s), so lange sind sie unterwegs. */
  tidyS: [5, 8],
  tidyMoveS: 0.8,
} as const;

const R = FUND_RULES;
export const CELLS = R.columns * R.rows;
export const SHELF = {
  minX: (-(R.columns - 1) / 2) * R.cell,
  maxX: ((R.columns - 1) / 2) * R.cell,
  minY: 0,
  maxY: (R.rows - 1) * R.cell,
} as const;

/** Mitte eines Fachs auf der Regalwand (x nach rechts, y nach oben). */
export function cellAt(cell: number): { x: number; y: number } {
  const [column, row] = [cell % R.columns, Math.floor(cell / R.columns)];
  return { x: SHELF.minX + column * R.cell, y: row * R.cell };
}

export type Clue = 'sorte' | 'farbe' | 'brett';

export interface Clerk {
  readonly slot: Slot;
  readonly hand: AimState;
  /** Gesuchtes Ding (Nummer: Sorte × Farben + Farbe). */
  want: number;
  clues: readonly Clue[];
  /** So viele Merkmale sind bekannt. */
  known: number;
  readyAt: number;
  /** Zuletzt falsch gegriffen um. */
  sulkedAt: number;
}

export interface FundEvent {
  readonly type: 'found' | 'wrong' | 'ask' | 'tidy';
  readonly slot?: Slot;
  readonly cell: number;
  readonly item: number;
  readonly points: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'hell', min: 2, text: (n, c) => `${n} findet ${c}× nach einem Wort.` },
  { kind: 'top', stat: 'falsch', min: 3, text: (n, c) => `${n} verärgert ${c}× die Kundschaft.` },
];

export const kindOf = (item: number): number => Math.floor(item / R.colors);
export const colorOf = (item: number): number => item % R.colors;

export class FundLogic extends MatchRules<'hell' | 'falsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  /** Welches Ding in welchem Fach liegt. */
  readonly shelf: number[];
  readonly clerks: Clerk[];
  /** Zuletzt getauschte Spalten. */
  swap: { readonly a: number; readonly b: number; readonly at: number } | null = null;
  private tidyAt: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.shelf = Array.from({ length: CELLS }, (_, index) => index);
    for (let n = CELLS - 1; n > 0; n--) this.exchange(n, Math.floor(rng.next() * (n + 1)));
    this.clerks = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 2.4;
      const blank = { want: -1, clues: [], known: 1, readyAt: 0, sulkedAt: -9 };
      return { slot, hand: createAim(slot, x, R.cell), ...blank };
    });
    for (const clerk of this.clerks) this.welcome(clerk, 0);
    this.tidyAt = this.tidyIn();
  }

  clerk(slot: Slot): Clerk | undefined {
    return this.clerks.find((clerk) => clerk.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): null {
    const clerk = this.clerk(slot);
    if (clerk) setAimStick(clerk.hand, x, y);
    return null;
  }

  /** Fach unter der Hand. */
  under({ x, y }: { readonly x: number; readonly y: number }): number {
    const column = Math.round((x - SHELF.minX) / R.cell);
    return Math.round(y / R.cell) * R.columns + column;
  }

  /** Passt das Ding in Fach `cell` zu allem, was die Kundin bisher gesagt hat? */
  matches(clerk: Clerk, cell: number): boolean {
    const item = this.shelf[cell] ?? -1;
    const home = this.shelf.indexOf(clerk.want);
    return clerk.clues.slice(0, clerk.known).every((clue) => {
      if (clue === 'sorte') return kindOf(item) === kindOf(clerk.want);
      if (clue === 'farbe') return colorOf(item) === colorOf(clerk.want);
      return Math.floor(cell / R.columns) === Math.floor(home / R.columns);
    });
  }

  /** B: nachfragen. */
  ask(slot: Slot): FundEvent | null {
    const clerk = this.clerk(slot);
    if (!clerk || this.finished || this.clock.time < clerk.readyAt) return null;
    if (clerk.known >= clerk.clues.length) return null;
    clerk.known++;
    return { type: 'ask', slot, cell: -1, item: clerk.want, points: 0 };
  }

  grab(slot: Slot): FundEvent | null {
    const clerk = this.clerk(slot);
    const now = this.clock.time;
    if (!clerk || this.finished || now < clerk.readyAt) return null;
    const cell = this.under(clerk.hand);
    const item = this.shelf[cell] ?? -1;
    if (item !== clerk.want) {
      clerk.sulkedAt = now;
      clerk.readyAt = now + R.sulkS;
      this.board.add(slot, -R.wrong);
      this.tally.count(slot, 'falsch');
      return { type: 'wrong', slot, cell, item, points: -R.wrong };
    }
    const points = R.tips[clerk.known - 1] ?? 0;
    if (clerk.known === 1) this.tally.count(slot, 'hell');
    this.board.add(slot, points);
    this.welcome(clerk, now + R.walkInS);
    return { type: 'found', slot, cell, item, points };
  }

  step(dt: number): FundEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    for (const { hand } of this.clerks) stepAim(hand, dt, R.handSpeed, SHELF);
    const now = this.clock.time;
    if (now < this.tidyAt) return [];
    this.tidyAt = this.tidyIn();
    const a = Math.floor(this.rng.next() * R.columns);
    const b = (a + 1 + Math.floor(this.rng.next() * (R.columns - 1))) % R.columns;
    for (let row = 0; row < R.rows; row++) {
      this.exchange(row * R.columns + a, row * R.columns + b);
    }
    this.swap = { a, b, at: now };
    return [{ type: 'tidy', cell: a, item: b, points: 0 }];
  }

  /** Neue Kundin; nie zwei, die dasselbe Ding suchen. */
  private welcome(clerk: Clerk, readyAt: number): void {
    const taken = this.clerks.map(({ want }) => want);
    const free = this.shelf.filter((item) => !taken.includes(item));
    clerk.want = free[Math.floor(this.rng.next() * free.length)] ?? 0;
    const clues: Clue[] = ['sorte', 'farbe', 'brett'];
    const first = clues.splice(Math.floor(this.rng.next() * 3), 1);
    const second = clues.splice(Math.floor(this.rng.next() * 2), 1);
    clerk.clues = [...first, ...second, ...clues];
    clerk.known = 1;
    clerk.readyAt = readyAt;
  }

  private tidyIn(): number {
    const [from, to] = R.tidyS;
    return this.clock.time + from + this.rng.next() * (to - from);
  }

  private exchange(a: number, b: number): void {
    const [x = 0, y = 0] = [this.shelf[a], this.shelf[b]];
    this.shelf[a] = y;
    this.shelf[b] = x;
  }
}
