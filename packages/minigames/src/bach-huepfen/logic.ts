/**
 * Logik von Bach-Hüpfen (rein, MG-082): Ein Bach aus sieben Reihen, an beiden Seiten Ufer. In jeder
 * Reihe liegen feste Steine und Schildkröten, die kurz nach dem Betreten abtauchen und an anderer
 * Stelle wieder auftauchen. Auf jedem Stein ist nur für einen Platz.
 */
import { gapToLead, RaceRules, type HighlightRule, type Racer } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BACH_RULES = {
  /** Spalten und Reihen; Reihe 0 und `rows` sind die Ufer. */
  cols: 7,
  rows: 8,
  crossings: 7,
  solid: 2,
  turtles: 2,
  hopS: 0.34,
  restS: 0.06,
  /** Wer hinten liegt, springt flinker: je Stein Rückstand, höchstens. */
  hurry: { per: 0.018, max: 0.3 },
  /** Zu früh gedrückt? So lange vor der Landung zählt der Druck trotzdem. */
  earlyS: 0.25,
  /** So lange trägt eine Schildkröte, und so lange ist sie weg. */
  diveS: 1.1,
  awayS: [1.6, 2.6],
  /** Im Wasser, dann klettert man auf dem letzten festen Stein wieder heraus. */
  swimS: 1.3,
  /** Ab dieser Auslenkung zielt der Stick, darunter geht es geradeaus. */
  aimFrom: 0.35,
} as const;

export interface Cell {
  readonly col: number;
  readonly row: number;
}

export interface Stone {
  readonly id: number;
  readonly turtle: boolean;
  readonly row: number;
  col: number;
  /** Schildkröte: seit wann jemand draufsteht (−1 = niemand) und bis wann sie weg ist. */
  loadedAt: number;
  awayUntil: number;
}

export interface Hopper extends Racer {
  col: number;
  row: number;
  /** Woher der Sprung kommt und wann er begann und endet. */
  from: Cell;
  hopAt: number;
  landAt: number;
  hopping: boolean;
  /** Der Stein war besetzt: hoch und wieder zurück. */
  bounced: boolean;
  /** Druck kurz vor der Landung, wird danach ausgeführt. */
  queued: boolean;
  /** Letzter fester Halt. */
  home: Cell;
  swimUntil: number;
  crossings: number;
  aim: { x: number; y: number };
}

export type BachEvent =
  | { readonly type: 'hop' | 'land' | 'bank' | 'finish'; readonly slot: Slot }
  | { readonly type: 'boing' | 'splash' | 'out'; readonly slot: Slot }
  | { readonly type: 'dive' | 'rise'; readonly stone: Stone };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'nass', min: 3, text: (n, c) => `${n} geht ${c}× baden.` },
  { kind: 'top', stat: 'kroete', min: 5, text: (n, c) => `${n} reitet auf ${c} Schildkröten.` },
];

const R = BACH_RULES;

export class BachLogic extends RaceRules<'nass' | 'kroete'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.crossings * R.rows;
  readonly hoppers: Hopper[];
  readonly stones: Stone[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    // Ein Weg aus festen Steinen führt immer hinüber, der Rest liegt, wie er will.
    let path = rng.int(1, R.cols - 2);
    for (let row = 1; row < R.rows; row++) {
      path = Math.max(0, Math.min(R.cols - 1, path + rng.int(-1, 1)));
      this.lay(row, path, false);
      for (let n = 1; n < R.solid; n++) this.lay(row, this.freeCol(row), false);
      for (let n = 0; n < R.turtles; n++) this.lay(row, this.freeCol(row), true);
    }
    this.hoppers = slots.map((slot, index) => {
      const at = { col: Math.round(((index + 0.5) * R.cols) / slots.length - 0.5), row: 0 };
      return {
        ...{ slot, ...at, distance: 0, from: at, home: at, hopAt: -1, landAt: 0, hopping: false },
        ...{ bounced: false, queued: false, swimUntil: 0, crossings: 0, aim: { x: 0, y: 0 } },
      };
    });
  }

  hopper(slot: Slot): Hopper | undefined {
    return this.hoppers.find((hopper) => hopper.slot === slot);
  }

  aim(slot: Slot, x: number, y: number): void {
    const hopper = this.hopper(slot);
    if (hopper) hopper.aim = { x, y };
  }

  /** Was an dieser Stelle trägt: Ufer, Stein oder Schildkröte über Wasser. */
  stoneAt({ col, row }: Cell): Stone | 'bank' | null {
    if (col < 0 || col >= R.cols) return null;
    if (row === 0 || row === R.rows) return 'bank';
    const here = (stone: Stone) => stone.row === row && stone.col === col && !this.isAway(stone);
    return this.stones.find(here) ?? null;
  }

  isAway(stone: Stone): boolean {
    return this.clock.time < stone.awayUntil;
  }

  /** In welche Richtung es gerade geht: +1 hinüber, −1 zurück. */
  way(hopper: Hopper): 1 | -1 {
    return hopper.crossings % 2 === 0 ? 1 : -1;
  }

  /** Wohin der Stick zeigt: eines der acht Nachbarfelder, ohne Stick geradeaus. */
  target(hopper: Hopper): Cell {
    const { x, y } = hopper.aim;
    let [col, row] = [0, this.way(hopper) as number];
    if (Math.hypot(x, y) >= R.aimFrom) {
      const angle = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
      [col, row] = [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))];
    }
    const inside = (value: number, max: number) => Math.max(0, Math.min(max, value));
    return {
      col: inside(hopper.col + col, R.cols - 1),
      row: inside(hopper.row + row, R.rows),
    };
  }

  ready(hopper: Hopper): boolean {
    const now = this.clock.time;
    return !hopper.hopping && now >= hopper.landAt + R.restS && now >= hopper.swimUntil;
  }

  hop(slot: Slot): BachEvent | null {
    const hopper = this.hopper(slot);
    if (!hopper || this.finished) return null;
    if (!this.ready(hopper)) {
      hopper.queued = hopper.hopping && this.clock.time > hopper.landAt - R.earlyS;
      return null;
    }
    hopper.queued = false;
    const to = this.target(hopper);
    const from = { col: hopper.col, row: hopper.row };
    const taken = this.hoppers.some(
      (other) => other !== hopper && same(other, to) && this.clock.time >= other.swimUntil,
    );
    this.leave(hopper);
    const hurry = Math.min(R.hurry.max, gapToLead(hopper, this.hoppers) * R.hurry.per);
    const landAt = this.clock.time + R.hopS * (1 - hurry);
    Object.assign(hopper, {
      ...{ from, hopping: true, hopAt: this.clock.time, landAt },
      ...{ bounced: taken && !same(from, to) },
    });
    if (!hopper.bounced) Object.assign(hopper, to);
    return { type: hopper.bounced ? 'boing' : 'hop', slot };
  }

  step(dt: number): BachEvent[] {
    if (this.finished) return [];
    const events: BachEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const hopper of this.hoppers) {
      if (hopper.hopping && now >= hopper.landAt) this.land(hopper, events);
      if (hopper.swimUntil > 0 && now >= hopper.swimUntil) {
        Object.assign(hopper, { ...hopper.home, from: hopper.home, swimUntil: 0 });
        events.push({ type: 'out', slot: hopper.slot });
      }
      const next = hopper.queued && this.ready(hopper) ? this.hop(hopper.slot) : null;
      if (next) events.push(next);
    }
    for (const stone of this.stones) this.stepStone(stone, now, events);
    for (const hopper of this.hoppers) {
      const rows = this.way(hopper) === 1 ? hopper.row : R.rows - hopper.row;
      if (!hopper.hopping) hopper.distance = hopper.crossings * R.rows + rows;
    }
    const winner = this.settle(this.hoppers);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private land(hopper: Hopper, events: BachEvent[]): void {
    const { slot } = hopper;
    hopper.hopping = false;
    const under = this.stoneAt(hopper);
    if (under === null) {
      this.splash(hopper, events);
      return;
    }
    if (under !== 'bank' && under.turtle) {
      if (under.loadedAt < 0) under.loadedAt = this.clock.time;
      this.tally.count(slot, 'kroete');
    } else hopper.home = { col: hopper.col, row: hopper.row };
    const goal = this.way(hopper) === 1 ? R.rows : 0;
    if (hopper.row === goal) {
      hopper.crossings++;
      events.push({ type: 'bank', slot });
    } else events.push({ type: 'land', slot });
  }

  private splash(hopper: Hopper, events: BachEvent[]): void {
    hopper.swimUntil = this.clock.time + R.swimS;
    hopper.queued = false;
    this.tally.count(hopper.slot, 'nass');
    events.push({ type: 'splash', slot: hopper.slot });
  }

  private leave(hopper: Hopper): void {
    const under = this.stoneAt(hopper);
    if (under !== null && under !== 'bank') under.loadedAt = -1;
  }

  private stepStone(stone: Stone, now: number, events: BachEvent[]): void {
    if (stone.awayUntil > 0 && now >= stone.awayUntil) {
      stone.awayUntil = 0;
      events.push({ type: 'rise', stone });
    }
    if (stone.loadedAt < 0 || now < stone.loadedAt + R.diveS) return;
    const riders = this.hoppers.filter(
      (hopper) => !hopper.hopping && hopper.swimUntil === 0 && same(hopper, stone),
    );
    stone.loadedAt = -1;
    events.push({ type: 'dive', stone: { ...stone } });
    const [low, high] = R.awayS;
    stone.awayUntil = now + low + this.rng.next() * (high - low);
    stone.col = this.freeCol(stone.row);
    for (const rider of riders) this.splash(rider, events);
  }

  private lay(row: number, col: number, turtle: boolean): void {
    this.stones.push({ id: this.stones.length, turtle, row, col, loadedAt: -1, awayUntil: 0 });
  }

  private freeCol(row: number): number {
    const used = new Set(this.stones.filter((stone) => stone.row === row).map(({ col }) => col));
    const free = Array.from({ length: R.cols }, (_, col) => col).filter((col) => !used.has(col));
    return this.rng.pick(free);
  }
}

export function same(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}
