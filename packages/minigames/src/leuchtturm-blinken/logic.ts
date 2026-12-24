/**
 * Logik von Leuchtturm-Blinken (rein, MG-100): Jede Runde wiederholt der Turm ein Muster aus zwei
 * bis fünf Zeichen, danach blinken alle verdeckt weiter, so viele Zeichen sie sich trauen. Gezählt
 * wird bis zum ersten Fehler, und erst beim Auflösen. Ziel ist der Hafen; wer in der Runde, in der
 * jemand ankommt, am weitesten ist, gewinnt.
 */
import {
  drawSome,
  MatchRules,
  RecallRounds,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Sign = 'kurz' | 'lang';

export const TURM_RULES = {
  /** Länge des Musters, wie viele Zeichen man davon sieht und wie lange das dauert. */
  rounds: [
    { period: 2, shown: 5, showS: 3.4 },
    { period: 3, shown: 6, showS: 4 },
    { period: 3, shown: 6, showS: 3.8 },
    { period: 4, shown: 7, showS: 4.3 },
    { period: 4, shown: 7, showS: 4.1 },
    { period: 5, shown: 8, showS: 4.6 },
  ],
  litS: { kurz: 0.2, lang: 0.56 },
  gapS: 0.24,
  leadInS: 0.4,
  answers: 5,
  askS: 3.2,
  solveS: 2.2,
  /** Takt, in dem die Zeichen aufgelöst werden. */
  solveStepS: 0.34,
  /** So weit treibt ein Fehler das Boot zurück. */
  slip: 1,
  wind: [1, 1, 1, 2, 2, 3],
  maxFog: 2,
  goal: 40,
} as const;
const R = TURM_RULES;

export interface Boat {
  readonly slot: Slot;
  /** Verdeckte Antworten dieser Runde. */
  answers: Sign[];
  /** Richtig je Antwort; nach dem ersten Fehler zählt nichts mehr. */
  hits: boolean[];
  gain: number;
}

export type TurmEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'blink'; readonly sign: Sign; readonly fog: boolean }
  | { readonly type: 'answer'; readonly boat: Boat }
  | { readonly type: 'result'; readonly boat: Boat; readonly gain: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'allein',
    min: 2,
    text: (name, n) => `${name} weiß ${n} Zeichen ganz allein.`,
  },
  { kind: 'top', stat: 'nebel', min: 3, text: (name) => `${name} macht den meisten Nebel.` },
  { kind: 'top', stat: 'glatt', min: 2, text: (name, n) => `${name} blinkt ${n}× fehlerfrei.` },
];

export class TurmLogic extends MatchRules<'allein' | 'nebel' | 'glatt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly boats: Boat[];
  readonly rounds = new RecallRounds({
    rounds: R.rounds.length,
    leadS: 0.4,
    showS: (round) => this.draw(round),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  /** Muster dieser Runde: gezeigte Zeichen und dahinter die Lösung. */
  signs: Sign[] = [];
  /** Zeichen, die im Nebel verschwinden. */
  fogged: ReadonlySet<number> = new Set();
  /** Beginn jedes Zeichens ab Rundenanfang (s). */
  private starts: number[] = [];
  /** So viele Zeichen der Lösung sind schon gezeigt. */
  solved = 0;
  /** Dehnung der Leuchtzeiten in dieser Runde. */
  private pace = 1;
  private lit = 0;
  private wrong = 0;
  private arrived = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.boats = slots.map((slot) => ({ slot, answers: [], hits: [], gain: 0 }));
  }

  override get finished(): boolean {
    const { phase } = this.rounds;
    return phase === 'ende' || (this.arrived && phase !== 'loesen') || super.finished;
  }

  get shown(): number {
    return R.rounds[this.rounds.round]?.shown ?? 0;
  }

  get solution(): Sign[] {
    return this.signs.slice(this.shown);
  }

  /** Vor dem Hafen schiebt der Wind: In den letzten Runden zählt jedes Zeichen mehr. */
  get wind(): number {
    return R.wind[this.rounds.round] ?? 1;
  }

  boat(slot: Slot): Boat | undefined {
    return this.boats.find((boat) => boat.slot === slot);
  }

  /** Zeichen, das gerade leuchtet (Nummer), sonst `null`. */
  get glowing(): number | null {
    if (this.rounds.phase !== 'zeigen') return null;
    const n = this.lit - 1;
    const sign = this.signs[n];
    const since = this.rounds.since(this.clock.time) - (this.starts[n] ?? 0);
    return sign && since < R.litS[sign] * this.pace ? n : null;
  }

  /** So viele Zeichen hat der Turm schon geblinkt. */
  get blinked(): number {
    return this.rounds.phase === 'zeigen' ? this.lit : this.shown;
  }

  answer(slot: Slot, sign: Sign): TurmEvent | null {
    const boat = this.boat(slot);
    if (!boat || this.finished || this.rounds.phase !== 'fragen') return null;
    if (boat.answers.length >= R.answers) return null;
    boat.answers.push(sign);
    if (this.boats.every(({ answers }) => answers.length === R.answers)) {
      this.rounds.hurry(this.clock.time, 0.4);
    }
    return { type: 'answer', boat };
  }

  step(dt: number): TurmEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: TurmEvent[] = [];
    const phase = this.rounds.poll(now);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'loesen') this.judge();
    if (this.rounds.phase === 'loesen' && this.solved < R.answers) {
      if (this.rounds.since(now) >= (this.solved + 0.5) * R.solveStepS)
        events.push(...this.solve());
    }
    const next = this.starts[this.lit] ?? Infinity;
    if (this.rounds.phase === 'zeigen' && this.lit < this.shown && this.rounds.since(now) >= next) {
      const sign = this.signs[this.lit] ?? 'kurz';
      events.push({ type: 'blink', sign, fog: this.fogged.has(this.lit) });
      this.lit++;
    }
    return events;
  }

  /** Denkt sich ein Muster aus und liefert, wie lange der Turm dafür braucht. */
  private draw(round: number): number {
    const { period, showS, shown } = R.rounds[round] ?? R.rounds[0];
    const { rng } = this;
    let pattern: Sign[];
    const repeats = (every: number) =>
      this.signs.slice(every, shown).every((sign, n) => sign === this.signs[n]);
    // Keine kürzere Regel darf zu den gezeigten Zeichen passen, sonst wäre die Lösung strittig.
    do {
      pattern = Array.from({ length: period }, () => (rng.next() < 0.5 ? 'kurz' : 'lang'));
      this.signs = Array.from(
        { length: shown + R.answers },
        (_, n) => pattern[n % period] ?? 'kurz',
      );
    } while (pattern.some((_, every) => every > 0 && repeats(every)));
    // Der Nebel nimmt nur Zeichen, die man aus der Wiederholung erschließen kann.
    const spots = Array.from({ length: shown - period }, (_, n) => n + period);
    this.fogged = new Set(drawSome(spots, Math.min(R.maxFog, this.wrong), rng));
    this.wrong = 0;
    this.lit = 0;
    for (const boat of this.boats) Object.assign(boat, { answers: [], hits: [], gain: 0 });
    let at = 0;
    const starts = this.signs.slice(0, shown).map((sign) => {
      const start = at;
      at += R.litS[sign] + R.gapS;
      return start;
    });
    // Muster mit vielen langen Zeichen blinkt er etwas flotter, damit jede Runde gleich lang ist.
    this.pace = (showS - R.leadInS) / at;
    this.starts = starts.map((start) => R.leadInS + start * this.pace);
    return showS;
  }

  /** Welche Antworten gelten: alle bis zum ersten Fehler. */
  private judge(): void {
    this.solved = 0;
    for (const boat of this.boats) {
      const wrong = boat.answers.findIndex((sign, n) => sign !== this.solution[n]);
      boat.hits = boat.answers.map((_, n) => wrong < 0 || n < wrong);
    }
  }

  /** Löst das nächste Zeichen auf, für alle Boote gleichzeitig. */
  private solve(): TurmEvent[] {
    const n = this.solved++;
    const events: TurmEvent[] = [];
    for (const boat of this.boats) {
      const { hits, slot } = boat;
      const hit = hits[n];
      // Nach dem ersten Fehler oder nach dem letzten gewagten Zeichen bleibt das Boot liegen.
      if (hit === undefined || (n > 0 && !hits[n - 1])) continue;
      const alone = this.boats.length > 1 && this.boats.every((o) => o === boat || !o.hits[n]);
      const gain = (hit ? (alone ? 2 : 1) : -R.slip) * this.wind;
      boat.gain += gain;
      if (hit && alone) this.tally.count(slot, 'allein');
      if (!hit) {
        this.wrong++;
        this.tally.count(slot, 'nebel');
      } else if (n === R.answers - 1) this.tally.count(slot, 'glatt');
      if (this.board.add(slot, gain) >= R.goal) this.arrived = true;
      events.push({ type: 'result', boat, gain });
    }
    return events;
  }
}
