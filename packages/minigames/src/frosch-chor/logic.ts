/**
 * Logik von Frosch-Chor (rein, MG-032): Phrasen aus kurzen und langen Tönen für alle zugleich.
 * Kurz zählt der Einsatz, lang Einsatz und Ausklang. Nach jeder Phrase bekommt das
 * Solo (×3), wer den Schlusston genau traf und am weitesten hinten liegt.
 */
import {
  LagTrim,
  MatchRules,
  gradeOf,
  missedAfter,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FROSCH_RULES = {
  beat: 0.62,
  quicker: 0.955,
  minBeat: 0.44,
  /** So viele Schläge vor dem Ton startet die Welle in der Teichmitte. */
  travelBeats: 2.5,
  /** Töne je Phrase als Länge in Schlägen; ab 1,5 ist der Ton lang, 0 heißt Pause. */
  phrases: [
    [1, 1, 1, 1],
    [2, 1, 1],
    [1, 1, 2],
    [1, 2, 1],
    [1, 0, 1, 1],
    [2, 2],
    [1, 1, 0, 1],
  ],
  /** Gehalten wird bis kurz vor den nächsten Schlag. */
  holdShare: 0.7,
  points: { perfect: 2, good: 1 },
  soloFactor: 3,
  /** Falscher Einsatz: heiser, so lange kommt kein Ton. */
  hoarseS: 0.4,
} as const;

export interface Tone {
  readonly id: number;
  readonly at: number;
  /** Ausklang eines langen Tons, `null` = kurz. */
  readonly until: number | null;
  readonly travelS: number;
  /** Schlusston der Phrase: entscheidet über das Solo. */
  readonly last: boolean;
}

export interface Frog {
  readonly slot: Slot;
  /** Nummern der schon gesungenen Töne. */
  readonly sung: Set<number>;
  /** Langer Ton, der gerade gehalten wird. */
  holding: Tone | null;
  hoarseUntil: number;
  croakAt: number;
  /** Schlusston dieser Phrase genau getroffen? */
  closed: boolean;
}

export type FroschEvent =
  | {
      readonly type: 'croak';
      readonly slot: Slot;
      readonly perfect: boolean;
      readonly long: boolean;
    }
  | { readonly type: 'fade'; readonly slot: Slot; readonly perfect: boolean }
  | { readonly type: 'hoarse' | 'solo'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'solo', min: 2, text: (name, n) => `${name} singt ${n} Soli.` },
  { kind: 'top', stat: 'perfect', min: 10, text: (name, n) => `${name} quakt ${n}× goldrichtig.` },
  { kind: 'top', stat: 'hoarse', min: 4, text: (name) => `${name} ist völlig heiser.` },
];

export class FroschLogic extends MatchRules<'solo' | 'perfect' | 'hoarse'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly frogs: Frog[];
  readonly lag = new LagTrim();
  /** Töne unterwegs oder gerade fällig, ältester zuerst. */
  tones: Tone[] = [];
  solo: Slot | null = null;
  private phrase = -1;
  private beatS: number = FROSCH_RULES.beat;
  private phraseEnd = 1.9;
  private serial = 0;
  /** Wann das Solo der laufenden Phrasen vergeben wird. */
  private readonly rulings: number[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.frogs = slots.map((slot) => ({
      slot,
      sung: new Set<number>(),
      holding: null,
      hoarseUntil: 0,
      croakAt: -1,
      closed: false,
    }));
  }

  frog(slot: Slot): Frog | undefined {
    return this.frogs.find((frog) => frog.slot === slot);
  }

  press(slot: Slot): FroschEvent | null {
    const frog = this.frog(slot);
    const now = this.clock.time;
    if (!frog || this.finished) return null;
    const off = (tone: Tone) => Math.abs(this.lag.offset(slot, now, tone.at));
    const tone = this.tones
      .filter((entry) => !frog.sung.has(entry.id))
      .sort((a, b) => off(a) - off(b))[0];
    const grade = tone && now >= frog.hoarseUntil ? gradeOf(off(tone)) : null;
    if (tone && now >= frog.hoarseUntil) this.lag.learn(slot, now, tone.at);
    if (!tone || !grade) {
      const fresh = now >= frog.hoarseUntil;
      frog.hoarseUntil = now + FROSCH_RULES.hoarseS;
      if (!fresh) return null;
      this.tally.count(slot, 'hoarse');
      return { type: 'hoarse', slot };
    }
    frog.sung.add(tone.id);
    frog.croakAt = now;
    this.credit(frog, grade === 'perfect');
    if (tone.last) frog.closed = grade === 'perfect';
    if (tone.until !== null) frog.holding = tone;
    return { type: 'croak', slot, perfect: grade === 'perfect', long: tone.until !== null };
  }

  release(slot: Slot): FroschEvent | null {
    const frog = this.frog(slot);
    if (!frog?.holding || this.finished) return null;
    return this.fade(frog, this.lag.meant(slot, this.clock.time));
  }

  step(dt: number): FroschEvent[] {
    if (this.finished) return [];
    const events: FroschEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.phraseEnd - FROSCH_RULES.travelBeats * this.beatS) this.compose();
    for (const frog of this.frogs) {
      const until = frog.holding?.until;
      // Wer nie loslässt, klingt einfach aus.
      if (until && now > missedAfter(until)) events.push(this.fade(frog, now));
    }
    this.tones = this.tones.filter((entry) => now <= missedAfter(entry.until ?? entry.at));
    if (this.rulings[0] !== undefined && now >= this.rulings[0]) {
      this.rulings.shift();
      this.award(events);
    }
    return events;
  }

  private fade(frog: Frog, meant: number): FroschEvent {
    const error = Math.abs(meant - (frog.holding?.until ?? meant));
    const grade = gradeOf(error);
    frog.holding = null;
    if (grade) this.credit(frog, grade === 'perfect');
    return { type: 'fade', slot: frog.slot, perfect: grade === 'perfect' };
  }

  private credit(frog: Frog, perfect: boolean): void {
    const { points } = FROSCH_RULES;
    const factor = this.solo === frog.slot ? FROSCH_RULES.soloFactor : 1;
    this.board.add(frog.slot, factor * (perfect ? points.perfect : points.good));
    if (perfect) this.tally.count(frog.slot, 'perfect');
  }

  /** Das Solo geht an die hinterste Person, die den Schlusston genau traf. */
  private award(events: FroschEvent[]): void {
    const points = (frog: Frog) => this.board.get(frog.slot);
    const best = this.frogs.filter((frog) => frog.closed).sort((a, b) => points(a) - points(b))[0];
    for (const frog of this.frogs) frog.closed = false;
    this.solo = best?.slot ?? null;
    if (!best) return;
    this.tally.count(best.slot, 'solo');
    events.push({ type: 'solo', slot: best.slot });
  }

  private compose(): void {
    const R = FROSCH_RULES;
    this.phrase++;
    const start = this.phraseEnd;
    const beatS = (this.beatS = Math.max(R.minBeat, R.beat * R.quicker ** this.phrase));
    // Die erste Phrase ist immer schlicht, danach entscheidet das Los.
    const pick = this.phrase === 0 ? 0 : Math.floor(this.rng.next() * R.phrases.length);
    let beat = 0;
    const lengths = R.phrases[pick] ?? [];
    for (const [index, length] of lengths.entries()) {
      const at = start + beat * beatS;
      const until = length > 1.4 ? at + (length - 1 + R.holdShare) * beatS : null;
      if (length > 0 && this.clock.limitS > (until ?? at) + 0.35) {
        const travelS = R.travelBeats * beatS;
        const last = index === lengths.length - 1;
        this.tones.push({ id: this.serial++, at, until, travelS, last });
      }
      beat += Math.max(1, length);
    }
    // Ein Schlag Luft holen; so steht das Solo fest, bevor der nächste Ton fällig ist.
    this.phraseEnd = start + (beat + 1) * beatS;
    this.rulings.push(this.phraseEnd - 0.2);
  }
}
