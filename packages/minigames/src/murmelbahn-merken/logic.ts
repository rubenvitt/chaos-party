/**
 * Logik von Murmelbahn-Merken (rein, MG-211): ein Brett mit sechs Reihen Weichen. Jede Runde sieht
 * man kurz Sterne, Löcher und wem welches Glas gehört. Dann rollen alle Murmeln Reihe für Reihe
 * gleichzeitig; wer vor einer Weiche nichts drückt, den schickt sie irgendwohin.
 *
 * Spalten sind ganze Zahlen von −5 bis 5, je Reihe geht es genau eine Spalte nach links oder rechts.
 */
import {
  drawSome,
  MatchRules,
  RecallRounds,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const MURMEL_RULES = {
  rows: 6,
  edge: 5,
  /** Sekunden je Reihe, von Runde zu Runde schneller. */
  rowS: [0.85, 0.8, 0.74, 0.68, 0.62],
  showS: 3.2,
  solveS: 1.6,
  stars: 7,
  holes: 5,
  points: { stern: 2, loch: -2, glas: 5, gast: 1 },
} as const;
const R = MURMEL_RULES;
const ROUNDS = R.rowS.length;

export type Side = -1 | 1;
export type Fixture = 'stern' | 'loch';

export interface Marble {
  readonly slot: Slot;
  /** Spalte, aus der sie gerade kommt, und die, in die sie rollt. */
  from: number;
  x: number;
  /** Gewählte Richtung für die nächste Weiche. */
  choice: Side | null;
  gain: number;
  bumped: boolean;
}

export type MurmelEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'switch'; readonly marble: Marble }
  | { readonly type: 'bump'; readonly marble: Marble }
  | { readonly type: 'touch'; readonly marble: Marble; readonly fixture: Fixture }
  | { readonly type: 'glass'; readonly marble: Marble; readonly owner: Slot | null };

/** Schlüssel einer Stelle auf dem Brett. */
export const cell = (row: number, x: number): number => row * 100 + x + R.edge;

/** Spalten einer Reihe: gerade Reihen −5, −3 … 5, ungerade −4 … 4. */
export function columns(row: number): number[] {
  const all = Array.from({ length: R.edge * 2 + 1 }, (_, n) => n - R.edge);
  return all.filter((x) => Math.abs(x + row) % 2 === 1);
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'glas', min: 2, text: (name, n) => `${name} trifft ${n}× ins eigene Glas.` },
  { kind: 'top', stat: 'stern', min: 5, text: (name, n) => `${name} rollt über ${n} Sterne.` },
  { kind: 'top', stat: 'loch', min: 3, text: (name, n) => `${name} findet jedes Loch, ${n}×.` },
];

export class MurmelLogic extends MatchRules<'glas' | 'stern' | 'loch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly rounds = new RecallRounds({
    rounds: ROUNDS,
    leadS: 0.4,
    showS: () => R.showS,
    askS: (round) => R.rows * (R.rowS[round] ?? 0.7) + 0.25,
    solveS: R.solveS,
  });
  marbles: Marble[] = [];
  /** Was wo liegt (geheim, sobald zugedeckt ist). */
  readonly fixtures = new Map<number, Fixture>();
  /** Schon überrollte Stellen sind wieder offen. */
  readonly found = new Set<number>();
  /** Wem das Glas unter einer Spalte gehört. */
  readonly glasses = new Map<number, Slot>();
  /** Reihe, durch die gerade alle rollen (0 = noch oben). */
  row = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.marbles = slots.map((slot, index) => {
      const x = index * 2 - (slots.length - 1);
      // Bei drei Murmeln läge die Mitte zwischen den Rinnen.
      const start = slots.length % 2 === 0 ? x : x + 1;
      return { slot, from: start, x: start, choice: null, gain: 0, bumped: false };
    });
    this.starts = this.marbles.map(({ x }) => x);
  }

  private readonly starts: number[];

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  marble(slot: Slot): Marble | undefined {
    return this.marbles.find((marble) => marble.slot === slot);
  }

  get rowS(): number {
    return R.rowS[this.rounds.round] ?? 0.7;
  }

  /** Liegt alles offen? */
  get open(): boolean {
    return this.rounds.phase === 'zeigen' || this.rounds.phase === 'loesen';
  }

  /** Wie weit die Murmeln zur nächsten Reihe sind (0–1). */
  get rolled(): number {
    if (this.rounds.phase !== 'fragen' || this.row >= R.rows) return 0;
    return Math.min(1, this.rounds.since(this.clock.time) / this.rowS - this.row);
  }

  /** A oder B: Richtung an der nächsten Weiche, bis dorthin darf man sich umentscheiden. */
  steer(slot: Slot, side: Side): MurmelEvent | null {
    const marble = this.marble(slot);
    if (!marble || this.finished || this.rounds.phase !== 'fragen' || this.row >= R.rows)
      return null;
    if (marble.choice === side) return null;
    marble.choice = side;
    return { type: 'switch', marble };
  }

  step(dt: number): MurmelEvent[] {
    if (this.finished) return [];
    const { clock, rounds } = this;
    clock.tick(dt);
    const now = clock.time;
    const events: MurmelEvent[] = [];
    const phase = rounds.poll(now);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'zeigen') this.setUp();
    if (phase === 'loesen') events.push(...this.land());
    if (rounds.phase === 'fragen' && this.row < R.rows) {
      const due = Math.floor(rounds.since(now) / this.rowS + 1e-6);
      if (due > this.row) events.push(...this.roll());
    }
    return events;
  }

  private setUp(): void {
    const { rng } = this;
    this.row = 0;
    this.fixtures.clear();
    this.found.clear();
    this.glasses.clear();
    // Reihum andere Startrinnen, damit niemand immer außen beginnt.
    for (const [index, marble] of this.marbles.entries()) {
      const x = this.starts[(index + this.rounds.round) % this.starts.length] ?? 1;
      Object.assign(marble, { from: x, x, choice: null, gain: 0, bumped: false });
    }
    const spots = Array.from({ length: R.rows - 1 }, (_, n) => n + 1).flatMap((row) =>
      columns(row).map((x) => cell(row, x)),
    );
    for (const [n, key] of drawSome(spots, R.stars + R.holes, rng).entries()) {
      this.fixtures.set(key, n < R.stars ? 'stern' : 'loch');
    }
    const free = columns(R.rows);
    for (const { slot, x } of this.marbles) {
      // Mit einem Umweg erreichbar, sonst wäre der Weg schon vorgegeben.
      const near = free.filter((glass) => Math.abs(glass - x) < R.rows);
      const glass = rng.pick(near.length > 0 ? near : free);
      free.splice(free.indexOf(glass), 1);
      this.glasses.set(glass, slot);
    }
  }

  /** Alle Murmeln fallen eine Reihe weiter. */
  private roll(): MurmelEvent[] {
    const events: MurmelEvent[] = [];
    this.row++;
    const wants = new Map<Marble, number>();
    for (const marble of this.marbles) {
      const side = marble.choice ?? (this.rng.next() < 0.5 ? -1 : 1);
      const to = marble.x + side;
      wants.set(marble, Math.abs(to) > R.edge ? marble.x - side : to);
    }
    for (const marble of this.marbles) {
      const to = wants.get(marble) ?? marble.x;
      // Zwei Murmeln kommen immer von verschiedenen Seiten: Jede prallt dorthin zurück.
      const rival = this.marbles.some(
        (other) => other !== marble && other.x !== marble.x && wants.get(other) === to,
      );
      const back = marble.x - (to - marble.x);
      marble.bumped = rival && Math.abs(back) <= R.edge;
    }
    for (const marble of this.marbles) {
      const to = wants.get(marble) ?? marble.x;
      marble.from = marble.x;
      marble.x = marble.bumped ? 2 * marble.x - to : to;
      marble.choice = null;
      if (marble.bumped) events.push({ type: 'bump', marble });
      const key = cell(this.row, marble.x);
      const fixture = this.fixtures.get(key);
      if (!fixture) continue;
      this.found.add(key);
      this.tally.count(marble.slot, fixture);
      this.pay(marble, R.points[fixture]);
      events.push({ type: 'touch', marble, fixture });
    }
    return events;
  }

  private land(): MurmelEvent[] {
    return this.marbles.map((marble) => {
      const owner = this.glasses.get(marble.x) ?? null;
      if (owner === marble.slot) {
        this.tally.count(owner, 'glas');
        this.pay(marble, R.points.glas);
      } else if (owner !== null) this.board.add(owner, R.points.gast);
      return { type: 'glass', marble, owner };
    });
  }

  private pay(marble: Marble, points: number): void {
    marble.gain += points;
    this.board.add(marble.slot, points);
  }
}
