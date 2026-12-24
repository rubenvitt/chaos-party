/**
 * Logik von Farbklatsch (rein, MG-044): Kleckse nacheinander, für alle dieselben. Jeder gehört
 * einem Platz (oder niemandem) und trägt meist das Zeichen eines anderen. Alle antworten für sich,
 * solange der Klecks hängt; schneller sein bringt nichts.
 */
import { Deck, MatchRules, SIGNAL_GRACE_S, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KLECKS_RULES = {
  /** So lange hängt ein Klecks (s), am Anfang und am Ende. */
  showS: [2, 1.15],
  gapS: 0.4,
  /** Anteil Kleckse, deren Zeichen jemand anderem gehört. */
  conflict: 0.65,
  own: 3,
  other: 1,
  wrong: -1,
  /** Farbe im Gesicht nach einem Fehler. */
  blindS: 1.1,
  /** Jede fünfte richtige Antwort in Folge bringt extra. */
  streak: 5,
  streakBonus: 2,
  /** Ab hier zählt das Zeichen statt der Farbe (s vor Schluss). */
  flipS: 11,
} as const;

/** 0 = gehört niemandem. */
export type Owner = Slot | 0;

export interface Splat {
  readonly id: number;
  readonly color: Owner;
  readonly sign: Owner;
  /** Welche der beiden Angaben zählt. */
  readonly rule: 'farbe' | 'zeichen';
  readonly at: number;
  readonly until: number;
}

export interface Painter {
  readonly slot: Slot;
  /** Letzter beantworteter Klecks und ob es stimmte. */
  answered: number;
  right: boolean;
  answeredAt: number;
  blindUntil: number;
  streak: number;
}

export type KlecksEvent =
  | { readonly type: 'splat'; readonly splat: Splat }
  | { readonly type: 'flip' }
  | { readonly type: 'right'; readonly slot: Slot; readonly own: boolean; readonly bonus: boolean }
  | { readonly type: 'wrong'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'serie',
    min: 8,
    text: (name, n) => `${name} liegt ${n}× in Folge richtig.`,
  },
  { kind: 'top', stat: 'falsch', min: 3, text: (name, n) => `${name} hat ${n}× Farbe im Gesicht.` },
];

export const ownerOf = (splat: Splat): Owner => (splat.rule === 'farbe' ? splat.color : splat.sign);

export class KlecksLogic extends MatchRules<'serie' | 'falsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly painters: Painter[];
  splat: Splat | null = null;
  private readonly owners: Deck<Owner>;
  private nextAt = 0.9;
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, KLECKS_RULES.flipS);
    this.owners = new Deck<Owner>([...slots, 0], rng);
    this.painters = slots.map((slot) => {
      return { slot, answered: -1, right: false, answeredAt: -9, blindUntil: 0, streak: 0 };
    });
  }

  painter(slot: Slot): Painter | undefined {
    return this.painters.find((painter) => painter.slot === slot);
  }

  answer(slot: Slot, mine: boolean): KlecksEvent | null {
    const painter = this.painter(slot);
    const { splat } = this;
    const now = this.clock.time;
    if (!painter || !splat || this.finished || now < painter.blindUntil) return null;
    if (painter.answered === splat.id) return null;
    const R = KLECKS_RULES;
    const own = ownerOf(splat) === slot;
    painter.answered = splat.id;
    painter.answeredAt = now;
    painter.right = own === mine;
    if (!painter.right) {
      painter.streak = 0;
      painter.blindUntil = now + R.blindS;
      this.board.add(slot, Math.max(R.wrong, -this.board.get(slot)));
      this.tally.count(slot, 'falsch');
      return { type: 'wrong', slot };
    }
    painter.streak++;
    this.tally.peak(slot, 'serie', painter.streak);
    const bonus = painter.streak % R.streak === 0;
    this.board.add(slot, (own ? R.own : R.other) + (bonus ? R.streakBonus : 0));
    return { type: 'right', slot, own, bonus };
  }

  step(dt: number): KlecksEvent[] {
    if (this.finished) return [];
    const events: KlecksEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) {
      events.push({ type: 'flip' });
      // Kurz Luft, damit alle die neue Regel lesen können.
      this.nextAt = Math.max(this.nextAt, this.clock.time + 1.6);
      if (this.splat) this.drop();
    }
    const now = this.clock.time;
    if (this.splat && now >= this.splat.until + SIGNAL_GRACE_S) this.drop();
    if (!this.splat && now >= this.nextAt) {
      const [early, late] = KLECKS_RULES.showS;
      const until = now + early + (late - early) * this.clock.progress;
      if (until < this.clock.limitS) {
        this.splat = this.throwPaint(now, until);
        this.nextAt = until + SIGNAL_GRACE_S + KLECKS_RULES.gapS;
        events.push({ type: 'splat', splat: this.splat });
      }
    }
    return events;
  }

  /** Klecks abnehmen; wer nichts gesagt hat, verliert seine Serie. */
  private drop(): void {
    for (const painter of this.painters) {
      if (painter.answered !== this.splat?.id) painter.streak = 0;
    }
    this.splat = null;
  }

  private throwPaint(at: number, until: number): Splat {
    const owner = this.owners.draw();
    const others = this.slots.filter((slot) => slot !== owner);
    const clash = others.length > 0 && this.rng.next() < KLECKS_RULES.conflict;
    const decoy: Owner = clash ? this.rng.pick(others) : owner;
    const rule = this.clock.finale ? 'zeichen' : 'farbe';
    const [color, sign] = rule === 'farbe' ? [owner, decoy] : [decoy, owner];
    return { id: this.serial++, color, sign, rule, at, until };
  }
}
