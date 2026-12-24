/**
 * Logik von Specht-Trommel (rein, MG-031): Phrasen aus vier Schlägen, erst vom Specht, dann von
 * allen. Jede Note hat Zeitpunkt und Art; ein Druck sucht die nächste offene Note in Reichweite.
 * Mit jeder Phrase wird der Takt schneller, später kommen halbe Schläge dazu.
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

export const SPECHT_RULES = {
  /** Sekunden je Schlag in der ersten Phrase, danach mal `quicker`, nie unter `minBeat`. */
  beat: 0.62,
  quicker: 0.94,
  minBeat: 0.42,
  phraseBeats: 4,
  /** Pause zwischen Nachklopfen und nächster Phrase (Schläge). */
  restBeats: 1.5,
  /** Erste Phrasen: höchstens so viele Noten, dann eine mehr je Phrase. */
  firstNotes: 3,
  maxNotes: 6,
  /** Ab dieser Phrase gibt es halbe Schläge. */
  halvesFrom: 2,
  doubleChance: 0.36,
  points: { perfect: 2, good: 1 } satisfies Record<Grade, number>,
  cleanBonus: 3,
  /** Jede dritte Phrase ist die goldene und zählt vierfach. */
  golden: { every: 3, worth: 4 },
  splinterS: 0.4,
} as const;

export type Knock = 'a' | 'b';
export type Mark = Grade | 'wrong' | 'missed';

export interface Note {
  /** Schläge nach Beginn der Phrase. */
  readonly beat: number;
  readonly kind: Knock;
}

export interface Phrase {
  readonly serial: number;
  readonly notes: readonly Note[];
  readonly beatS: number;
  readonly callAt: number;
  readonly echoAt: number;
  /** Faktor auf alle Punkte dieser Phrase. */
  readonly worth: number;
}

export interface Drummer {
  readonly slot: Slot;
  marks: (Mark | null)[];
  /** Holzsplitter: bis dahin zählt kein Druck. */
  blockedUntil: number;
  knockAt: number;
  knock: Knock;
}

export type SpechtEvent =
  | { readonly type: 'phrase' | 'echo' }
  | { readonly type: 'call'; readonly kind: Knock }
  | { readonly type: 'knock'; readonly slot: Slot; readonly grade: Grade; readonly kind: Knock }
  | { readonly type: 'splinter'; readonly slot: Slot }
  | { readonly type: 'clean'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'clean', text: (name, n) => `${name} klopft ${n}× eine perfekte Phrase.` },
  { kind: 'top', stat: 'perfect', min: 8, text: (name, n) => `${name} trifft ${n}× genau.` },
  { kind: 'top', stat: 'splinter', min: 3, text: (name) => `${name} macht Kleinholz.` },
];

export class SpechtLogic extends MatchRules<'clean' | 'perfect' | 'splinter'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly drummers: Drummer[];
  readonly lag = new LagTrim();
  phrase: Phrase;
  /** Wie viele Noten der Specht schon vorgeklopft hat. */
  called = 0;
  private echoing = false;
  private settled = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.drummers = slots.map((slot) => ({
      slot,
      marks: [],
      blockedUntil: 0,
      knockAt: -1,
      knock: 'a',
    }));
    this.phrase = this.compose(0, 0.9);
  }

  drummer(slot: Slot): Drummer | undefined {
    return this.drummers.find((who) => who.slot === slot);
  }

  noteAt(index: number): number {
    const { notes, echoAt, beatS } = this.phrase;
    return echoAt + (notes[index]?.beat ?? 0) * beatS;
  }

  /** Klopfen gerade alle nach? */
  get echo(): boolean {
    return this.echoing;
  }

  press(slot: Slot, kind: Knock): SpechtEvent | null {
    const who = this.drummer(slot);
    const now = this.clock.time;
    if (!who || this.finished) return null;
    const firstAt = this.noteAt(0);
    // Mitwippen beim Zuhören kostet nichts.
    if (this.lag.offset(slot, now, firstAt) < -0.3 || this.settled) return null;
    if (now < who.blockedUntil) return this.splinter(who, now);
    who.knockAt = now;
    who.knock = kind;
    let hit = -1;
    let best = Infinity;
    for (const index of this.phrase.notes.keys()) {
      const off = Math.abs(this.lag.offset(slot, now, this.noteAt(index)));
      if (who.marks[index] === null && off < best) [hit, best] = [index, off];
    }
    const grade = gradeOf(best);
    if (hit >= 0) this.lag.learn(slot, now, this.noteAt(hit));
    if (!grade) return this.splinter(who, now);
    if (this.phrase.notes[hit]?.kind !== kind) {
      who.marks[hit] = 'wrong';
      return this.splinter(who, now);
    }
    who.marks[hit] = grade;
    this.board.add(slot, SPECHT_RULES.points[grade] * this.phrase.worth);
    if (grade === 'perfect') this.tally.count(slot, 'perfect');
    return { type: 'knock', slot, grade, kind };
  }

  step(dt: number): SpechtEvent[] {
    if (this.finished) return [];
    const events: SpechtEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const { notes, callAt, beatS } = this.phrase;
    const next = notes[this.called];
    if (next && now >= callAt + next.beat * beatS) {
      this.called++;
      events.push({ type: 'call', kind: next.kind });
    }
    if (!this.echoing && now >= this.phrase.echoAt - beatS * 0.6) {
      this.echoing = true;
      events.push({ type: 'echo' });
    }
    for (const who of this.drummers) {
      for (const index of notes.keys()) {
        if (who.marks[index] === null && now > missedAfter(this.noteAt(index)))
          who.marks[index] = 'missed';
      }
    }
    if (!this.settled && now > missedAfter(this.noteAt(notes.length - 1))) this.settle(events);
    const { phraseBeats, restBeats } = SPECHT_RULES;
    const endAt = this.phrase.echoAt + (phraseBeats + restBeats) * beatS;
    if (now >= endAt && this.settled) {
      this.phrase = this.compose(this.phrase.serial + 1, now);
      events.push({ type: 'phrase' });
    }
    return events;
  }

  private settle(events: SpechtEvent[]): void {
    this.settled = true;
    for (const who of this.drummers) {
      if (!who.marks.every((mark) => mark === 'perfect' || mark === 'good')) continue;
      this.board.add(who.slot, SPECHT_RULES.cleanBonus * this.phrase.worth);
      this.tally.count(who.slot, 'clean');
      events.push({ type: 'clean', slot: who.slot });
    }
  }

  private splinter(who: Drummer, now: number): SpechtEvent | null {
    const fresh = now >= who.blockedUntil;
    who.blockedUntil = now + SPECHT_RULES.splinterS;
    if (!fresh) return null;
    this.tally.count(who.slot, 'splinter');
    return { type: 'splinter', slot: who.slot };
  }

  private compose(serial: number, at: number): Phrase {
    const R = SPECHT_RULES;
    const beatS = Math.max(R.minBeat, R.beat * R.quicker ** serial);
    const count = Math.min(R.maxNotes, R.firstNotes + Math.floor(serial / 2));
    const grid = serial >= R.halvesFrom ? 0.5 : 1;
    const free = Array.from({ length: (R.phraseBeats - grid) / grid }, (_, n) => (n + 1) * grid);
    while (free.length > count - 1) free.splice(Math.floor(this.rng.next() * free.length), 1);
    const kinds = [0, ...free].map((beat): Note => {
      return { beat, kind: this.rng.next() < R.doubleChance ? 'b' : 'a' };
    });
    this.called = 0;
    this.echoing = false;
    // Passt die Phrase nicht mehr ganz in die Zeit, bleibt der Specht stumm.
    const length = beatS * R.phraseBeats * 2;
    const fits = this.clock.fitsBeforeEnd(length + 0.35);
    this.settled = !fits;
    const notes = fits ? kinds : [];
    for (const who of this.drummers) who.marks = notes.map(() => null);
    const worth = serial % R.golden.every === R.golden.every - 1 ? R.golden.worth : 1;
    return { serial, notes, beatS, callAt: at, echoAt: at + R.phraseBeats * beatS, worth };
  }
}
