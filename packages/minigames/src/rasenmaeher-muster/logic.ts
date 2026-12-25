/**
 * Logik von Rasenmäher-Muster (rein, MG-122): Die Mäher fahren von Feldmitte zu Feldmitte. Dort
 * gilt die zuletzt gewünschte Richtung. Hohes Gras zählt 1, ab dem vierten Feld einer geraden
 * Bahn 2, ab dem achten 3. Kurven, kurzes Gras, Steine und Rempler brechen die Bahn ab. Das Gras
 * wächst nach; Maulwurfshügel kündigen sich an und sind danach Hindernisse.
 */
import {
  MatchRules,
  Raster,
  Territory,
  arenaLayout,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const MOW_RULES = {
  cols: 13,
  rows: 9,
  /** Felder je Sekunde. */
  speed: 4.4,
  /** Ab so vielen Feldern am Stück zählt jedes 2 bzw. 3. */
  steps: [4, 8],
  regrowS: 9,
  stones: 5,
  stallS: 1.1,
  moleFirstS: 6,
  moleEveryS: 5,
  moleWarnS: 1.8,
  moleS: 9,
  /** Stick-Auslenkung, ab der eine neue Richtung gilt. */
  steerFrom: 0.35,
} as const;

export const LAWN = new Raster(MOW_RULES.cols, MOW_RULES.rows);
export const MOW_ARENA = arenaLayout({
  form: 'eckig',
  halfX: MOW_RULES.cols / 2,
  halfZ: MOW_RULES.rows / 2,
});

/** Die vier Richtungen: rechts, hinten, links, vorn. */
export const DIRS = [
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
  { x: 0, z: -1 },
] as const;

export interface Mower {
  readonly slot: Slot;
  /** Feld, auf dem der Mäher steht oder das er gerade verlässt. */
  cell: number;
  /** Feld, zu dem er unterwegs ist (`null` = steht). */
  next: number | null;
  /** Anteil des Wegs zu `next`. */
  way: number;
  dir: number;
  wish: number;
  /** Hohe Felder am Stück auf der laufenden Geraden. */
  streak: number;
  stallUntil: number;
}

export interface Molehill {
  readonly cell: number;
  readonly upAt: number;
  readonly goneAt: number;
  up: boolean;
}

export type MowEvent =
  | { type: 'mow'; slot: Slot; cell: number; points: number }
  | { type: 'crash'; slot: Slot; cell: number }
  | { type: 'mole'; phase: 'warn' | 'up'; cell: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'bahn', min: 8, text: (name, n) => `${name} mäht ${n} Felder am Stück.` },
  { kind: 'top', stat: 'felder', text: (name, n) => `${name} mäht ${n} Felder hohes Gras.` },
  { kind: 'top', stat: 'rumms', min: 3, text: (name, n) => `${name} fährt ${n}× gegen Steine.` },
];

/** Punkte für das `streak`-te Feld einer Geraden. */
export function laneValue(streak: number): number {
  return 1 + MOW_RULES.steps.filter((from) => streak >= from).length;
}

export class MowLogic extends MatchRules<'bahn' | 'felder' | 'rumms'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly mowers: Mower[];
  /** Wer ein Feld zuletzt gemäht hat; `0` = hohes Gras. */
  readonly lawn = new Territory(LAWN.size);
  readonly regrowAt: number[] = new Array<number>(LAWN.size).fill(0);
  readonly stones: readonly number[];
  readonly moles: Molehill[] = [];
  private nextMoleAt: number = MOW_RULES.moleFirstS;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const { cols, rows, stones } = MOW_RULES;
    this.mowers = slots.map((slot, index) => {
      const left = index % 3 === 0;
      const front = index < 2 ? left : !left;
      const cell = (front ? 1 : rows - 2) * cols + (left ? 1 : cols - 2);
      return {
        slot,
        cell,
        next: null,
        way: 0,
        dir: left ? 0 : 2,
        wish: left ? 0 : 2,
        streak: 0,
        stallUntil: 0,
      };
    });
    // Steine nie am Rand und nie Kante an Kante: Um jeden führt ein Weg herum.
    const inner = LAWN.where(
      ({ x, z }) => Math.abs(x) < cols / 2 - 2 && Math.abs(z) < rows / 2 - 1,
    );
    const placed: number[] = [];
    for (let tries = 0; placed.length < stones && tries < 200; tries++) {
      const cell = rng.pick(inner);
      if (!placed.includes(cell) && this.near(cell, placed)) placed.push(cell);
    }
    this.stones = placed;
  }

  mower(slot: Slot): Mower | undefined {
    return this.mowers.find((mower) => mower.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const mower = this.mower(slot);
    if (!mower || Math.hypot(x, y) < MOW_RULES.steerFrom) return;
    if (Math.abs(x) >= Math.abs(y)) mower.wish = x > 0 ? 0 : 2;
    else mower.wish = y > 0 ? 1 : 3;
  }

  /** Lage des Mähers zwischen den Feldern. */
  place(mower: Mower): { x: number; z: number } {
    const from = LAWN.center(mower.cell);
    if (mower.next === null) return from;
    const to = LAWN.center(mower.next);
    return { x: from.x + (to.x - from.x) * mower.way, z: from.z + (to.z - from.z) * mower.way };
  }

  tall(cell: number): boolean {
    return this.lawn.at(cell) === 0;
  }

  /** Stein oder aufgeworfener Hügel. */
  solid(cell: number): boolean {
    return this.stones.includes(cell) || this.moles.some((mole) => mole.cell === cell && mole.up);
  }

  step(dt: number): MowEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const events: MowEvent[] = [];
    const now = this.clock.time;
    this.stepMoles(now, events);
    for (let cell = 0; cell < LAWN.size; cell++) {
      if (!this.tall(cell) && now >= (this.regrowAt[cell] ?? 0)) this.lawn.claim(cell, 0);
    }
    // Reihum anfangen: Wollen zwei dasselbe Feld, hat nicht immer derselbe Vorfahrt.
    const first = Math.floor(now * 7) % this.mowers.length;
    for (const mower of [...this.mowers.slice(first), ...this.mowers.slice(0, first)]) {
      this.drive(mower, dt, now, events);
    }
    return events;
  }

  private drive(mower: Mower, dt: number, now: number, events: MowEvent[]): void {
    if (now < mower.stallUntil) return;
    if (mower.next === null) {
      if (!this.depart(mower, now, events)) return;
    }
    mower.way += dt * MOW_RULES.speed;
    if (mower.way < 1 || mower.next === null) return;
    const rest = mower.way - 1;
    mower.cell = mower.next;
    mower.next = null;
    mower.way = 0;
    this.mow(mower, now, events);
    // Ohne Halt weiter: Der Rest des Schritts gehört schon dem nächsten Feld.
    if (this.depart(mower, now, events)) mower.way = rest;
  }

  /** Nächstes Feld wählen; `false` = steht (Rand, Stein, anderer Mäher). */
  private depart(mower: Mower, now: number, events: MowEvent[]): boolean {
    if (mower.dir !== mower.wish) {
      mower.dir = mower.wish;
      mower.streak = 0;
    }
    const dir = DIRS[mower.dir] ?? DIRS[0];
    const next = LAWN.step(mower.cell, dir.x, dir.z);
    if (next === null) {
      mower.streak = 0;
      return false;
    }
    if (this.solid(next)) {
      mower.streak = 0;
      mower.stallUntil = now + MOW_RULES.stallS;
      this.tally.count(mower.slot, 'rumms');
      events.push({ type: 'crash', slot: mower.slot, cell: next });
      return false;
    }
    if (
      this.mowers.some((other) => other !== mower && (other.cell === next || other.next === next))
    )
      return false;
    mower.next = next;
    return true;
  }

  private mow(mower: Mower, now: number, events: MowEvent[]): void {
    const { slot, cell } = mower;
    if (!this.tall(cell)) {
      mower.streak = 0;
      return;
    }
    mower.streak++;
    const points = laneValue(mower.streak);
    this.lawn.claim(cell, slot);
    this.regrowAt[cell] = now + MOW_RULES.regrowS;
    this.board.add(slot, points);
    this.tally.count(slot, 'felder');
    this.tally.peak(slot, 'bahn', mower.streak);
    events.push({ type: 'mow', slot, cell, points });
  }

  private stepMoles(now: number, events: MowEvent[]): void {
    const { moleEveryS, moleWarnS, moleS } = MOW_RULES;
    for (const mole of [...this.moles]) {
      if (now >= mole.goneAt) this.moles.splice(this.moles.indexOf(mole), 1);
      else if (!mole.up && now >= mole.upAt) {
        mole.up = true;
        events.push({ type: 'mole', phase: 'up', cell: mole.cell });
      }
    }
    if (now < this.nextMoleAt) return;
    this.nextMoleAt += moleEveryS;
    if (!this.clock.fitsBeforeEnd(moleWarnS)) return;
    const taken = [...this.stones, ...this.moles.map((mole) => mole.cell)];
    const free = LAWN.where(({ x, z }) => {
      const cell = LAWN.at(x, z);
      const away = this.mowers.every((mower) => {
        const at = this.place(mower);
        return Math.hypot(at.x - x, at.z - z) > 2;
      });
      return away && LAWN.neighbors(cell).length === 4 && this.near(cell, taken);
    });
    if (free.length === 0) return;
    const cell = this.rng.pick(free);
    this.moles.push({ cell, upAt: now + moleWarnS, goneAt: now + moleWarnS + moleS, up: false });
    events.push({ type: 'mole', phase: 'warn', cell });
  }

  /** Liegt `cell` weit genug (mehr als ein Feld, auch schräg) von allen `others`? */
  private near(cell: number, others: readonly number[]): boolean {
    const a = LAWN.center(cell);
    return others.every((other) => {
      const b = LAWN.center(other);
      return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) > 1;
    });
  }
}
