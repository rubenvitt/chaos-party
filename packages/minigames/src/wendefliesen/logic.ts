/**
 * Logik von Wendefliesen (rein, MG-125): Figuren hüpfen in vier Richtungen von Fliese zu Fliese.
 * Eine lose Fliese klappt beim Landen auf die Farbe des Slots; drei eigene in Zeile oder Spalte
 * rasten ein und zählen doppelt. Eine Runde endet nach Zeit oder wenn nichts Loses mehr da ist.
 */
import {
  MatchRules,
  Raster,
  Territory,
  arenaLayout,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FLIESEN_RULES = {
  cols: 13,
  rows: 9,
  hopS: 0.38,
  /** Rundenlänge und Pause danach (alles klappt zurück). */
  roundS: 9.6,
  pauseS: 1.4,
  /** Was eine Runde zählt. */
  weights: [1, 1, 1, 2],
  looseValue: 1,
  fixedValue: 2,
  steerFrom: 0.35,
} as const;

export const FLIESEN = new Raster(FLIESEN_RULES.cols, FLIESEN_RULES.rows);
export const FLIESEN_ARENA = arenaLayout({
  form: 'insel',
  halfX: FLIESEN_RULES.cols / 2 + 0.3,
  halfZ: FLIESEN_RULES.rows / 2 + 0.3,
  height: 0.7,
});

export const HOPS = [
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
  { x: 0, z: -1 },
] as const;

export interface Hopper {
  readonly slot: Slot;
  /** Fliese, auf der die Figur steht oder zu der sie springt. */
  cell: number;
  from: number;
  /** Landezeit des laufenden Sprungs (≤ jetzt = steht). */
  landAt: number;
  landed: boolean;
  heading: number;
  dir: number | null;
}

export type FliesenEvent =
  | { type: 'flip'; slot: Slot; cell: number; stolen: boolean }
  | { type: 'lock'; slot: Slot; cells: readonly number[] }
  | { type: 'round'; phase: 'start' | 'end'; round: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'reihen', min: 2, text: (name, n) => `${name} rastet ${n} Reihen ein.` },
  {
    kind: 'top',
    stat: 'geklaut',
    min: 4,
    text: (name, n) => `${name} dreht ${n} fremde Fliesen um.`,
  },
  { kind: 'top', stat: 'huepfer', min: 20, text: (name, n) => `${name} hüpft ${n}×.` },
];

const LINES: readonly (readonly (readonly number[])[])[] = Array.from(
  { length: FLIESEN.size },
  (_, cell) =>
    [HOPS[0], HOPS[1]].flatMap(({ x, z }) =>
      [-2, -1, 0]
        .map((start) => [0, 1, 2].map((n) => FLIESEN.step(cell, x * (start + n), z * (start + n))))
        .map((line) => line.filter((c) => c !== null))
        .filter((line) => line.length === 3),
    ),
);

export class FliesenLogic extends MatchRules<'reihen' | 'geklaut' | 'huepfer'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly hoppers: Hopper[];
  readonly floor = new Territory(FLIESEN.size);
  readonly locked: boolean[] = new Array<boolean>(FLIESEN.size).fill(false);
  round = 0;
  /** Ende der laufenden Runde bzw. Pause. */
  private until: number = FLIESEN_RULES.roundS;
  pausing = false;
  /** Punkte aus fertigen Runden. */
  private readonly banked = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.hoppers = slots.map((slot) => ({
      slot,
      cell: 0,
      from: 0,
      landAt: 0,
      landed: true,
      heading: 0,
      dir: null,
    }));
    this.line();
  }

  override get finished(): boolean {
    return super.finished || this.round >= FLIESEN_RULES.weights.length;
  }

  get weight(): number {
    return FLIESEN_RULES.weights[this.round] ?? 1;
  }

  hopper(slot: Slot): Hopper | undefined {
    return this.hoppers.find((hopper) => hopper.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const hopper = this.hopper(slot);
    if (!hopper) return;
    if (Math.hypot(x, y) < FLIESEN_RULES.steerFrom) hopper.dir = null;
    else if (Math.abs(x) >= Math.abs(y)) hopper.dir = x > 0 ? 0 : 2;
    else hopper.dir = y > 0 ? 1 : 3;
  }

  step(dt: number): FliesenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: FliesenEvent[] = [];
    if (this.pausing) {
      if (now < this.until) return events;
      this.pausing = false;
      if (++this.round >= FLIESEN_RULES.weights.length) return events;
      this.until = now + FLIESEN_RULES.roundS;
      this.floor.owners.fill(0);
      this.locked.fill(false);
      this.line();
      events.push({ type: 'round', phase: 'start', round: this.round });
    }
    // Reihum anfangen, damit nicht immer derselbe zuerst auf eine freie Fliese darf.
    const first = Math.floor(now * 60) % this.hoppers.length;
    for (const hopper of [...this.hoppers.slice(first), ...this.hoppers.slice(0, first)]) {
      if (now < hopper.landAt) continue;
      if (!hopper.landed) {
        hopper.landed = true;
        this.land(hopper, events);
      }
      this.hop(hopper, now);
    }
    this.score();
    if (now >= this.until || this.locked.every(Boolean)) {
      for (const { slot, score } of this.board.entries()) this.banked.set(slot, score);
      this.pausing = true;
      this.until = now + FLIESEN_RULES.pauseS;
      events.push({ type: 'round', phase: 'end', round: this.round });
    }
    return events;
  }

  private hop(hopper: Hopper, now: number): void {
    const dir = hopper.dir === null ? undefined : HOPS[hopper.dir];
    if (!dir) return;
    hopper.heading = Math.atan2(dir.x, dir.z);
    const next = FLIESEN.step(hopper.cell, dir.x, dir.z);
    if (next === null || this.hoppers.some((other) => other.cell === next)) return;
    hopper.from = hopper.cell;
    hopper.cell = next;
    hopper.landAt = now + FLIESEN_RULES.hopS;
    hopper.landed = false;
    this.tally.count(hopper.slot, 'huepfer');
  }

  private land({ slot, cell }: Hopper, events: FliesenEvent[]): void {
    if (this.locked[cell]) return;
    const before = this.floor.at(cell);
    // Eine Wendefliese klappt bei jedem Tritt: die eigene lose also wieder weg.
    this.floor.claim(cell, before === slot ? 0 : slot);
    if (before === slot) {
      events.push({ type: 'flip', slot, cell, stolen: false });
      return;
    }
    if (before !== 0) this.tally.count(slot, 'geklaut');
    events.push({ type: 'flip', slot, cell, stolen: before !== 0 });
    const cells = this.lines(cell).filter((line) => line.every((c) => this.floor.at(c) === slot));
    const fresh = [...new Set(cells.flat())].filter((c) => !this.locked[c]);
    if (fresh.length === 0) return;
    for (const c of fresh) this.locked[c] = true;
    this.tally.count(slot, 'reihen');
    events.push({ type: 'lock', slot, cells: fresh });
  }

  /** Alle Dreierreihen (Zeile und Spalte) durch eine Fliese. */
  lines(cell: number): readonly (readonly number[])[] {
    return LINES[cell] ?? [];
  }

  private score(): void {
    const { looseValue, fixedValue } = FLIESEN_RULES;
    for (const slot of this.slots) {
      let sum = 0;
      for (const [cell, owner] of this.floor.owners.entries()) {
        if (owner === slot) sum += this.locked[cell] ? fixedValue : looseValue;
      }
      this.board.set(slot, (this.banked.get(slot) ?? 0) + sum * this.weight);
    }
  }

  /** Aufstellung: jeder in einer Ecke, jede Runde eine weiter. */
  private line(): void {
    const { cols, rows } = FLIESEN_RULES;
    const corners = [
      [1, 1],
      [cols - 2, rows - 2],
      [1, rows - 2],
      [cols - 2, 1],
    ] as const;
    for (const [index, hopper] of this.hoppers.entries()) {
      const [col, row] = corners[(index + this.round) % corners.length] ?? corners[0];
      const cell = row * cols + col;
      Object.assign(hopper, { cell, from: cell, landAt: 0, landed: true });
      this.floor.claim(cell, hopper.slot);
    }
  }
}
