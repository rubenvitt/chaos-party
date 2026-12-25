/**
 * Logik von Fehlerbild (rein, MG-144): Zwei Bilder mit denselben Dingen an denselben Stellen, einige
 * davon sehen rechts anders aus. Jeder schiebt seine eigene Lupe von Ding zu Ding und hat genau so
 * viele Stempel, wie es Unterschiede gibt. Was gestempelt wurde, sieht man erst beim Auflösen.
 */
import {
  drawSome,
  MatchRules,
  RecallRounds,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

/** Was an einem Ding anders sein kann. */
export const CHANGES = ['klein', 'schief', 'ohne', 'farbe'] as const;
export type Change = (typeof CHANGES)[number];

/** Die Dinge im Bild. `ohne` nimmt ihnen ihr Beiwerk (Hut, Flügel, Mond …), `farbe` färbt es um. */
export const MOTIFS = [
  'pilz',
  'tanne',
  'igel',
  'blume',
  'vogel',
  'falter',
  'eule',
  'schnecke',
  'ballon',
  'haus',
  'fisch',
  'mond',
] as const;

export const BILD_RULES = {
  /** Je Bild: Dinge und Unterschiede. */
  pictures: [
    { items: 7, changes: 2 },
    { items: 9, changes: 3 },
    { items: 10, changes: 3 },
    { items: 12, changes: 4 },
    { items: 12, changes: 4 },
  ],
  columns: 4,
  rows: 3,
  cell: { x: 1.62, y: 1.5 },
  jitter: 0.2,
  showS: 0.6,
  askS: 7.6,
  /** Haben alle ihre Stempel verbraucht, geht es nach dieser Zeit weiter. */
  hurryS: 0.5,
  solveS: 2.6,
  /** Beim Auflösen kommt ein Fehler nach dem anderen dran (s). */
  revealS: 0.42,
  right: 3,
  wrong: 2,
  /** Extra, wenn man alle Unterschiede hat. */
  all: 2,
  /** So viel Mal zählt jedes Bild. */
  factors: [1, 1, 2, 3, 4],
} as const;
const R = BILD_RULES;

export interface Item {
  readonly motif: number;
  /** Lage im Bild, von dessen Mitte aus (m). */
  readonly x: number;
  readonly y: number;
  /** Anders als im linken Bild? */
  readonly change: Change | null;
}

export interface Seeker {
  readonly slot: Slot;
  /** Ding unter der Lupe. */
  at: number;
  stamps: number;
  marked: Set<number>;
  gain: number;
}

export type BildEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'next' | 'stamp'; readonly slot: Slot }
  | { readonly type: 'found'; readonly item: number }
  | { readonly type: 'result'; readonly seeker: Seeker };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'alle', text: (name, n) => `${name} findet ${n}× jeden Fehler im Bild.` },
  { kind: 'top', stat: 'daneben', min: 4, text: (name) => `${name} sieht überall Gespenster.` },
  { kind: 'top', stat: 'treffer', min: 8, text: (name, n) => `${name} hat ${n} Fehler entdeckt.` },
];

export class BildLogic extends MatchRules<'alle' | 'daneben' | 'treffer'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly seekers: Seeker[];
  readonly rounds = new RecallRounds({
    rounds: R.pictures.length,
    leadS: 0.3,
    showS: (round) => this.paint(round),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  /** Dinge in Leserichtung, so wandert auch die Lupe. */
  items: Item[] = [];
  /** Schon aufgelöste Fehler (Nummern aus `items`). */
  shown: number[] = [];
  private closed = true;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.seekers = slots.map((slot) => ({ slot, at: 0, stamps: 0, marked: new Set(), gain: 0 }));
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  get factor(): number {
    return R.factors[this.rounds.round] ?? 1;
  }

  get changes(): number {
    return this.items.filter(({ change }) => change !== null).length;
  }

  seeker(slot: Slot): Seeker | undefined {
    return this.seekers.find((seeker) => seeker.slot === slot);
  }

  /** A: Die Lupe rückt zum nächsten Ding, das man noch nicht gestempelt hat. */
  next(slot: Slot): BildEvent | null {
    const seeker = this.seeker(slot);
    if (!seeker || this.rounds.phase !== 'fragen' || seeker.stamps === 0) return null;
    this.advance(seeker);
    return { type: 'next', slot };
  }

  /** B: Ding unter der Lupe stempeln; ob es stimmte, zeigt erst das Auflösen. */
  stamp(slot: Slot): BildEvent | null {
    const seeker = this.seeker(slot);
    if (!seeker || this.rounds.phase !== 'fragen' || seeker.stamps === 0) return null;
    seeker.marked.add(seeker.at);
    seeker.stamps--;
    this.advance(seeker);
    if (this.seekers.every(({ stamps }) => stamps === 0)) {
      this.rounds.hurry(this.clock.time, R.hurryS);
    }
    return { type: 'stamp', slot };
  }

  step(dt: number): BildEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const phase = this.rounds.poll(this.clock.time);
    if (phase) return [{ type: 'phase', phase }];
    return this.rounds.phase === 'loesen' ? this.reveal() : [];
  }

  private advance(seeker: Seeker): void {
    if (seeker.marked.size === this.items.length) return;
    do seeker.at = (seeker.at + 1) % this.items.length;
    while (seeker.marked.has(seeker.at));
  }

  private paint(round: number): number {
    const { rng } = this;
    const plan = R.pictures[round] ?? R.pictures[0];
    const cells = Array.from({ length: R.columns * R.rows }, (_, n) => n);
    const chosen = drawSome(cells, plan.items, rng).sort((a, b) => a - b);
    const motifs = drawSome(
      MOTIFS.map((_, n) => n),
      plan.items,
      rng,
    );
    const odd = drawSome(
      chosen.map((_, n) => n),
      plan.changes,
      rng,
    );
    // Lauter verschiedene Arten von Unterschieden, solange es reicht.
    const kinds = drawSome(CHANGES, plan.changes, rng);
    const wobble = () => (rng.next() * 2 - 1) * R.jitter;
    this.items = chosen.map((cell, n) => ({
      motif: motifs[n] ?? 0,
      x: ((cell % R.columns) - (R.columns - 1) / 2) * R.cell.x + wobble(),
      y: ((R.rows - 1) / 2 - Math.floor(cell / R.columns)) * R.cell.y + wobble(),
      change: odd.includes(n) ? (kinds[odd.indexOf(n)] ?? 'klein') : null,
    }));
    // Jeder fängt woanders an, damit niemand der Lupe eines anderen hinterherläuft.
    const start = Math.floor(rng.next() * plan.items);
    for (const [index, seeker] of this.seekers.entries()) {
      const at = (start + Math.round((index * plan.items) / this.seekers.length)) % plan.items;
      Object.assign(seeker, { at, stamps: plan.changes, marked: new Set(), gain: 0 });
    }
    this.shown = [];
    this.closed = false;
    return R.showS;
  }

  /** Löst Fehler für Fehler auf; am Ende kommen Abzüge und das Extra dran. */
  private reveal(): BildEvent[] {
    const due = Math.floor(this.rounds.since(this.clock.time) / R.revealS);
    const left = this.items.flatMap(({ change }, n) => {
      return change && !this.shown.includes(n) ? [n] : [];
    });
    const [item] = left;
    if (item !== undefined) {
      if (due <= this.shown.length) return [];
      this.shown.push(item);
      for (const seeker of this.seekers) {
        if (seeker.marked.has(item)) this.pay(seeker, R.right);
      }
      return [{ type: 'found', item }];
    }
    if (this.closed || due <= this.shown.length) return [];
    this.closed = true;
    return this.seekers.map((seeker) => {
      const { marked, slot } = seeker;
      const hits = [...marked].filter((n) => this.items[n]?.change).length;
      const full = hits === this.changes;
      this.pay(seeker, (full ? R.all : 0) - (marked.size - hits) * R.wrong);
      this.tally.count(slot, 'treffer', hits);
      this.tally.count(slot, 'daneben', marked.size - hits);
      if (full) this.tally.count(slot, 'alle');
      return { type: 'result', seeker };
    });
  }

  private pay(seeker: Seeker, points: number): void {
    const before = this.board.get(seeker.slot);
    this.board.add(seeker.slot, points * this.factor);
    seeker.gain += this.board.get(seeker.slot) - before;
  }
}
