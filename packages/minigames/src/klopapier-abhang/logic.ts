/**
 * Logik von Klopapier-Abhang (rein, MG-086): Alle rollen denselben Hang hinunter. Eine Rolle legt
 * ihr Papier hinter sich aus und wird dabei kleiner und schneller. Auf fremdem Papier wickelt sie
 * es auf und wird wieder dick. Dicke Rollen walzen Kiesel platt, dünne stolpern, Stümpfe halten
 * alle auf.
 */
import {
  gapToLead,
  pullAlong,
  RaceRules,
  type HighlightRule,
  type Racer,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KLO_RULES = {
  course: 420,
  halfX: 4.6,
  steer: 5.4,
  /** Tempo der dicken, der dünnen und der leeren Rolle. */
  speed: { full: 8, thin: 13, empty: 6 },
  /** Wie schnell das Tempo folgt (1/s). */
  pull: 1.6,
  /** Papier reicht so weit (m); aufwickeln gibt je Meter so viel zurück. */
  paperM: 75,
  windUp: 0.045,
  cell: { length: 2, width: 0.92 },
  radius: { empty: 0.3, full: 0.75 },
  /** Ab dieser Dicke werden Kiesel plattgewalzt. */
  sturdy: 0.45,
  pebble: { keep: 0.35, wobbleS: 0.5, reach: 0.35, cost: 0.03 },
  stump: { keep: 0.1, reach: 0.55 },
  /** Abstand der Hindernisse und ihr Anteil an Stümpfen. */
  everyM: 4.5,
  stumps: 0.45,
  /** Windschatten: Wer hinten liegt, rollt etwas flotter. */
  draft: { per: 0.006, max: 0.08 },
  maxGap: 20,
} as const;

const R = KLO_RULES;

export interface Roll extends Racer {
  x: number;
  /** Liegt noch am Start, bis man sie mit dem Stick anstupst. */
  resting: boolean;
  steer: number;
  speed: number;
  /** Papier auf der Rolle, 0–1. */
  paper: number;
  winding: boolean;
  wobbleUntil: number;
}

export interface Bump {
  readonly id: number;
  readonly x: number;
  readonly at: number;
  readonly stump: boolean;
  /** Plattgewalzt. */
  flat: boolean;
}

export type KloEvent =
  | { readonly type: 'trip' | 'crash' | 'empty' | 'wind' | 'finish'; readonly slot: Slot }
  | { readonly type: 'flatten'; readonly slot: Slot; readonly bump: Bump }
  | { readonly type: 'paper'; readonly cell: number; readonly slot: Slot | null };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'leer', min: 1, text: (n) => `${n} ist nur noch eine Papprolle.` },
  { kind: 'top', stat: 'klau', min: 3, text: (n) => `${n} klaut am liebsten fremdes Papier.` },
];

export const PAPER_COLS = Math.round((2 * R.halfX) / R.cell.width);

export class KloLogic extends RaceRules<'leer' | 'klau'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.course;
  readonly rolls: Roll[];
  readonly bumps: Bump[] = [];
  /** Wem das Papier auf einem Feld gehört (`cellAt`). */
  readonly paper = new Map<number, Slot>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    for (let at = 24; at < R.course - 8; at += R.everyM * (0.6 + rng.next() * 0.8)) {
      const x = (rng.next() * 2 - 1) * (R.halfX - 0.4);
      const stump = rng.next() < R.stumps;
      this.bumps.push({ id: this.bumps.length, x, at, stump, flat: false });
    }
    this.rolls = slots.map((slot, index) => ({
      ...{ slot, distance: 0, x: (index - (slots.length - 1) / 2) * 2.2, resting: true, steer: 0 },
      ...{ speed: 3, paper: 1, winding: false, wobbleUntil: 0 },
    }));
  }

  roll(slot: Slot): Roll | undefined {
    return this.rolls.find((roll) => roll.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const roll = this.roll(slot);
    if (!roll) return;
    roll.steer = Math.max(-1, Math.min(1, x));
    if (Math.hypot(x, y) > 0.2) roll.resting = false;
  }

  radiusOf({ paper }: Roll): number {
    return R.radius.empty + (R.radius.full - R.radius.empty) * Math.sqrt(paper);
  }

  /** Nummer des Papierfelds an dieser Stelle. */
  cellAt(x: number, at: number): number {
    const col = Math.max(0, Math.min(PAPER_COLS - 1, Math.floor((x + R.halfX) / R.cell.width)));
    return Math.floor(at / R.cell.length) * PAPER_COLS + col;
  }

  step(dt: number): KloEvent[] {
    if (this.finished) return [];
    const events: KloEvent[] = [];
    this.clock.tick(dt);
    for (const roll of this.rolls) this.move(roll, dt, events);
    this.jostle();
    for (const roll of this.rolls) pullAlong(roll, this.rolls, R.maxGap);
    const winner = this.settle(this.rolls);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private move(roll: Roll, dt: number, events: KloEvent[]): void {
    if (roll.resting) return;
    const { speed } = R;
    const thin = speed.full + (speed.thin - speed.full) * (1 - roll.paper);
    const draft = Math.min(R.draft.max, gapToLead(roll, this.rolls) * R.draft.per);
    const target = (roll.paper > 0 ? thin : speed.empty) * (1 + draft);
    roll.speed += (target - roll.speed) * Math.min(1, R.pull * dt);
    const wobbles = this.clock.time < roll.wobbleUntil;
    const x = roll.x + roll.steer * R.steer * (wobbles ? 0.3 : 1) * dt;
    const edge = R.halfX - this.radiusOf(roll) * 0.6;
    roll.x = Math.max(-edge, Math.min(edge, x));
    const before = roll.distance;
    roll.distance += roll.speed * dt;
    this.unroll(roll, before, events);
    for (const bump of this.bumps) {
      if (bump.flat || bump.at <= before || bump.at > roll.distance) continue;
      this.hit(roll, bump, events);
    }
  }

  /** Papier auslegen oder fremdes aufwickeln, je nachdem, worüber man gerade rollt. */
  private unroll(roll: Roll, before: number, events: KloEvent[]): void {
    const { slot } = roll;
    const metres = roll.distance - before;
    const cell = this.cellAt(roll.x, before);
    const owner = this.paper.get(cell);
    const fresh = Math.floor(before / R.cell.length) !== Math.floor(roll.distance / R.cell.length);
    if (owner !== undefined && owner !== slot) {
      if (!roll.winding) {
        this.tally.count(slot, 'klau');
        events.push({ type: 'wind', slot });
      }
      roll.winding = true;
      roll.paper = Math.min(1, roll.paper + R.windUp * metres);
      if (fresh) {
        this.paper.delete(cell);
        events.push({ type: 'paper', cell, slot: null });
      }
      return;
    }
    roll.winding = false;
    if (roll.paper <= 0) return;
    roll.paper -= metres / R.paperM;
    if (owner === undefined) {
      this.paper.set(cell, slot);
      events.push({ type: 'paper', cell, slot });
    }
    if (roll.paper > 0) return;
    roll.paper = 0;
    this.tally.count(slot, 'leer');
    events.push({ type: 'empty', slot });
  }

  private hit(roll: Roll, bump: Bump, events: KloEvent[]): void {
    const { pebble, stump } = R;
    const reach = this.radiusOf(roll) * 0.8 + (bump.stump ? stump.reach : pebble.reach);
    const side = roll.x - bump.x;
    if (Math.abs(side) > reach) return;
    const { slot } = roll;
    if (bump.stump) {
      roll.speed *= stump.keep;
      // Prallt zur Seite ab, damit niemand hängen bleibt.
      roll.x = bump.x + (side < 0 ? -1 : 1) * reach;
      events.push({ type: 'crash', slot });
    } else if (roll.paper >= R.sturdy) {
      bump.flat = true;
      roll.paper -= pebble.cost;
      events.push({ type: 'flatten', slot, bump });
    } else {
      roll.speed *= pebble.keep;
      roll.wobbleUntil = this.clock.time + pebble.wobbleS;
      events.push({ type: 'trip', slot });
    }
  }

  /** Rollen, die sich berühren, schieben sich zur Seite; die dickere schiebt mehr. */
  private jostle(): void {
    this.rolls.forEach((a, index) => {
      for (const b of this.rolls.slice(index + 1)) {
        if (Math.abs(a.distance - b.distance) > 0.9) continue;
        const reach = this.radiusOf(a) + this.radiusOf(b);
        const gap = b.x - a.x;
        const overlap = reach - Math.abs(gap);
        if (overlap <= 0) continue;
        const way = gap < 0 ? -1 : 1;
        const [heavyA, heavyB] = [0.4 + a.paper, 0.4 + b.paper];
        const limit = R.halfX - 0.3;
        const place = (x: number) => Math.max(-limit, Math.min(limit, x));
        a.x = place(a.x - (way * overlap * heavyB) / (heavyA + heavyB));
        b.x = place(b.x + (way * overlap * heavyA) / (heavyA + heavyB));
      }
    });
  }
}
