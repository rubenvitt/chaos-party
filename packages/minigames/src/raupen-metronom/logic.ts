/**
 * Logik von Raupen-Metronom (rein, MG-036): Eine Takt-Uhr, je Schlag ein Blatt links oder rechts,
 * für alle dasselbe. Angesagt wird es einen Schlag vorher. Treffer klettern, die falsche Seite
 * rutscht. Wer zuerst oben ist, beendet das Rennen.
 */
import {
  BeatClock,
  LagTrim,
  MatchRules,
  gradeOf,
  missedAfter,
  type Grade,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RAUPEN_RULES = {
  /** Sekunden je Schlag am Anfang und am Ende. */
  slowS: 0.72,
  fastS: 0.52,
  firstBeatS: 1.6,
  top: 100,
  climb: { perfect: 2, good: 1 } satisfies Record<Grade, number>,
  /** Jedes siebte Blatt trägt einen Tautropfen: feste Punkte plus ein Anteil des Rückstands. */
  dew: { every: 7, points: 4, catchUp: 0.4 },
  slip: 1,
  /** Schluckauf nach einem Fehltritt: so lange zählt kein Druck. */
  hiccupS: 0.35,
  /** Anteil der Spielzeit, ab dem es Nacht ist. */
  nightFrom: 0.55,
  /** Gleiche Seite höchstens so oft nacheinander. */
  maxRun: 3,
} as const;

export type Side = 'a' | 'b';

export interface Leaf {
  readonly id: number;
  readonly at: number;
  readonly side: Side;
  readonly dew: boolean;
}

export interface Caterpillar {
  readonly slot: Slot;
  /** Nummer des letzten entschiedenen Blatts. */
  done: number;
  hiccupUntil: number;
  stepAt: number;
  side: Side;
}

export type RaupenEvent =
  | { readonly type: 'call'; readonly leaf: Leaf }
  | { readonly type: 'beat' | 'night' }
  | { readonly type: 'climb'; readonly slot: Slot; readonly grade: Grade; readonly dew: boolean }
  | { readonly type: 'slip' | 'top'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'dark', min: 8, text: (name, n) => `${name} klettert ${n}× im Dunkeln.` },
  { kind: 'top', stat: 'dew', min: 3, text: (name, n) => `${name} schlürft ${n} Tautropfen.` },
  { kind: 'top', stat: 'slip', min: 3, text: (name, n) => `${name} rutscht ${n}× ab.` },
];

export class RaupenLogic extends MatchRules<'dark' | 'dew' | 'slip'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly crawlers: Caterpillar[];
  readonly lag = new LagTrim();
  readonly beat: BeatClock;
  /** Angesagte und noch offene Blätter, ältestes zuerst. */
  leaves: Leaf[] = [];
  night = false;
  winner: Slot | null = null;
  private run = 0;
  private lastSide: Side = 'a';

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.crawlers = slots.map((slot) => ({
      slot,
      done: -1,
      hiccupUntil: 0,
      stepAt: -1,
      side: 'a',
    }));
    this.beat = new BeatClock(RAUPEN_RULES.slowS, RAUPEN_RULES.firstBeatS);
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  crawler(slot: Slot): Caterpillar | undefined {
    return this.crawlers.find((who) => who.slot === slot);
  }

  press(slot: Slot, side: Side): RaupenEvent | null {
    const who = this.crawler(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.hiccupUntil) return null;
    const off = (leaf: Leaf) => Math.abs(this.lag.offset(slot, now, leaf.at));
    const leaf = this.leaves.filter(({ id }) => id > who.done).sort((a, b) => off(a) - off(b))[0];
    // Vor dem ersten Blatt darf man die Knöpfe ausprobieren.
    if (!leaf) return null;
    const grade = gradeOf(off(leaf));
    this.lag.learn(slot, now, leaf.at);
    who.stepAt = now;
    who.side = side;
    if (!grade || leaf.side !== side) {
      if (grade) who.done = leaf.id;
      who.hiccupUntil = now + RAUPEN_RULES.hiccupS;
      this.board.add(slot, -RAUPEN_RULES.slip);
      this.tally.count(slot, 'slip');
      return { type: 'slip', slot };
    }
    who.done = leaf.id;
    const { climb, dew, top } = RAUPEN_RULES;
    const first = Math.max(...this.board.entries().map(({ score }) => score));
    const swing = dew.points + Math.round((first - this.board.get(slot)) * dew.catchUp);
    const height = this.board.add(slot, climb[grade] + (leaf.dew ? swing : 0));
    if (leaf.dew) this.tally.count(slot, 'dew');
    if (this.night) this.tally.count(slot, 'dark');
    if (height >= top) {
      this.winner = slot;
      return { type: 'top', slot };
    }
    return { type: 'climb', slot, grade, dew: leaf.dew };
  }

  step(dt: number): RaupenEvent[] {
    if (this.finished) return [];
    const events: RaupenEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (!this.night && this.clock.progress >= RAUPEN_RULES.nightFrom) {
      this.night = true;
      events.push({ type: 'night' });
    }
    if (this.beat.tick(now)) {
      const { slowS, fastS } = RAUPEN_RULES;
      if (this.beat.count > 0) events.push({ type: 'beat' });
      const leaf = this.sprout(this.beat.count, this.beat.nextAt);
      // Der übernächste Schlag richtet sich nach dem Tempo jetzt; das angesagte Blatt steht fest.
      this.beat.interval = slowS + (fastS - slowS) * this.clock.progress;
      if (missedAfter(leaf.at) < this.clock.limitS) {
        this.leaves.push(leaf);
        events.push({ type: 'call', leaf });
      }
    }
    this.leaves = this.leaves.filter((leaf) => now <= missedAfter(leaf.at));
    return events;
  }

  private sprout(id: number, at: number): Leaf {
    let side: Side = this.rng.next() < 0.5 ? 'a' : 'b';
    if (side === this.lastSide && this.run >= RAUPEN_RULES.maxRun) side = side === 'a' ? 'b' : 'a';
    this.run = side === this.lastSide ? this.run + 1 : 1;
    this.lastSide = side;
    const { every } = RAUPEN_RULES.dew;
    return { id, at, side, dew: id % every === every - 1 };
  }
}
