/**
 * Logik von Wer fehlt? (rein, MG-095): Jede Runde sitzt eine Gruppe auf der Bühne. Hinter dem
 * Vorhang verschwindet ein Tier, die übrigen tauschen Plätze und setzen Hüte auf. Vier Tiere stehen
 * zur Wahl: das fehlende, zwei, die noch da sind, und eines, das nie da war.
 */
import {
  drawSome,
  MatchRules,
  RecallRounds,
  SecretPicks,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, MinigameSecret, Slot } from '@chaos-party/minigame-sdk';

/** Name und Piktogramm je Tier (für die Auswahl am eigenen Controller). */
export const ANIMALS = [
  { id: 'baer', icon: '🐻', label: 'Bär' },
  { id: 'hase', icon: '🐰', label: 'Hase' },
  { id: 'frosch', icon: '🐸', label: 'Frosch' },
  { id: 'schwein', icon: '🐷', label: 'Schwein' },
  { id: 'pinguin', icon: '🐧', label: 'Pinguin' },
  { id: 'elefant', icon: '🐘', label: 'Elefant' },
  { id: 'fuchs', icon: '🦊', label: 'Fuchs' },
  { id: 'kueken', icon: '🐤', label: 'Küken' },
] as const;

export const FEHLT_RULES = {
  /** Tiere auf der Bühne je Runde. */
  groups: [4, 5, 6, 6, 7, 7],
  showS: [2.6, 2.8, 3, 2.8, 3, 2.8],
  /** Die letzten Vorstellungen zählen mehr. */
  factor: [1, 1, 1, 2, 2, 3],
  /** So lange ist der Vorhang am Ende des Zeigens und am Anfang des Fragens zu. */
  curtainS: 0.5,
  askS: 4.2,
  solveS: 1.8,
  /** Punkte fallen von `most` alle `dropS` um eins bis `least`. */
  most: 5,
  least: 2,
  dropS: 0.9,
  /** So viel bekommt jeder Kenner je falscher Antwort. */
  gift: 1,
} as const;
const R = FEHLT_RULES;

/** 0 oben, 1 rechts, 2 unten, 3 links. */
export type Choice = 0 | 1 | 2 | 3;

export interface Guess {
  readonly slot: Slot;
  /** Aufgedeckte Wahl der letzten Runde (`null` = nichts gewählt). */
  shown: Choice | null;
  value: number;
  gain: number;
  right: boolean;
}

export type FehltEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'chosen'; readonly guess: Guess }
  | { readonly type: 'result'; readonly guess: Guess };

/** Stick zu Auswahl, in Ruhe keine. */
export function choiceOf(x: number, y: number): Choice | null {
  if (Math.hypot(x, y) < 0.5) return null;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 1 : 3;
  return y > 0 ? 0 : 2;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'richtig',
    min: 4,
    text: (name, n) => `${name} vermisst ${n}× das richtige Tier.`,
  },
  { kind: 'top', stat: 'falsch', min: 3, text: (name) => `${name} lässt sich von Hüten täuschen.` },
  {
    kind: 'top',
    stat: 'blitz',
    min: 2,
    text: (name, n) => `${name} weiß es ${n}× auf den ersten Blick.`,
  },
];

export class FehltLogic extends MatchRules<'richtig' | 'falsch' | 'blitz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly guesses: Guess[];
  readonly rounds = new RecallRounds({
    rounds: R.groups.length,
    leadS: 0.3,
    showS: (round) => this.gather(round),
    askS: () => R.curtainS + R.askS,
    solveS: R.solveS,
  });
  /** Tiere der Runde in Sitzordnung (vorher), Nummern aus `ANIMALS`. */
  before: number[] = [];
  /** Sitzordnung nach dem Vorhang, ohne das fehlende. */
  after: number[] = [];
  options: number[] = [];
  missing = 0;
  readonly #picks: SecretPicks<Choice>;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.#picks = new SecretPicks(slots);
    this.guesses = slots.map((slot) => ({ slot, shown: null, value: 0, gain: 0, right: false }));
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  /** Wie weit der Vorhang zu ist (0 offen, 1 zu). */
  get curtain(): number {
    const now = this.clock.time;
    if (this.rounds.phase === 'zeigen') return Math.max(0, 1 - this.rounds.leftS(now) / R.curtainS);
    if (this.rounds.phase === 'fragen') return Math.max(0, 1 - this.rounds.since(now) / R.curtainS);
    return this.rounds.phase === 'warten' ? 1 : 0;
  }

  /** Darf man gerade wählen? */
  get asking(): boolean {
    return this.rounds.phase === 'fragen' && this.rounds.since(this.clock.time) >= R.curtainS;
  }

  /** So viel brächte eine richtige Antwort jetzt. */
  get worth(): number {
    const waited = this.rounds.since(this.clock.time) - R.curtainS;
    return Math.max(R.least, R.most - Math.floor(waited / R.dropS)) * this.factor;
  }

  get factor(): number {
    return R.factor[this.rounds.round] ?? 1;
  }

  hasChosen(slot: Slot): boolean {
    return this.#picks.has(slot);
  }

  aim(slot: Slot, x: number, y: number): void {
    this.#picks.aim(slot, choiceOf(x, y));
  }

  /** A oder angetippt: einmal je Runde. */
  choose(slot: Slot, option?: string): FehltEvent | null {
    const guess = this.guesses.find((entry) => entry.slot === slot);
    if (!guess || !this.asking || this.finished) return null;
    if (option !== undefined) {
      const index = this.options.findIndex((animal) => ANIMALS[animal]?.id === option);
      if (index < 0 || !this.#picks.pick(slot, index as Choice)) return null;
    } else if (!this.#picks.pick(slot)) return null;
    guess.value = this.worth;
    if (this.slots.every((other) => this.hasChosen(other))) this.rounds.hurry(this.clock.time, 0.3);
    return { type: 'chosen', guess };
  }

  /** Auswahl für den eigenen Controller; während des Zeigens gibt es nichts zu wählen. */
  secretOf(slot: Slot): MinigameSecret | null {
    if (this.finished || !this.slots.includes(slot)) return null;
    const { phase } = this.rounds;
    if (phase !== 'loesen' && !this.asking) return null;
    const options = this.options.flatMap((animal) => ANIMALS[animal] ?? []);
    const idOf = (choice: Choice | null) =>
      choice === null ? null : (options[choice]?.id ?? null);
    if (phase === 'loesen') {
      const shown = this.guesses.find((guess) => guess.slot === slot)?.shown ?? null;
      const name = ANIMALS[this.missing]?.label ?? '';
      return {
        prompt: `Gefehlt hat: ${name}`,
        options,
        aim: null,
        pick: idOf(shown),
        locked: true,
      };
    }
    const { aim, pick } = this.#picks.ofSlot(slot);
    return {
      prompt: pick === null ? 'Wer fehlt?' : 'Gewählt!',
      options,
      aim: pick === null ? idOf(aim) : null,
      pick: idOf(pick),
      locked: false,
    };
  }

  step(dt: number): FehltEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const phase = this.rounds.poll(this.clock.time);
    if (!phase) return [];
    const results = phase === 'loesen' ? this.solve() : [];
    return [{ type: 'phase', phase }, ...results];
  }

  private gather(round: number): number {
    const { rng } = this;
    const all = ANIMALS.map((_, animal) => animal);
    const size = R.groups[round] ?? 4;
    // Nie zweimal hintereinander dasselbe Tier vermissen.
    const last = this.missing;
    this.before = drawSome(all, size, rng);
    this.missing = rng.pick(this.before.filter((animal) => round === 0 || animal !== last));
    const here = this.before.filter((animal) => animal !== this.missing);
    this.after = drawSome(here, here.length, rng);
    const strangers = all.filter((animal) => !this.before.includes(animal));
    const wrong = [...drawSome(here, 2, rng), ...drawSome(strangers, 1, rng)];
    this.options = drawSome([this.missing, ...wrong], 4, rng);
    this.#picks.reveal();
    return R.showS[round] ?? 3;
  }

  private solve(): FehltEvent[] {
    const picks = this.#picks.reveal();
    for (const guess of this.guesses) {
      guess.shown = picks.get(guess.slot) ?? null;
      guess.right = guess.shown !== null && this.options[guess.shown] === this.missing;
    }
    // Nur wer wirklich falsch tippt, verschenkt etwas, nicht wer passt.
    const wrong = this.guesses.filter(({ right, shown }) => shown !== null && !right).length;
    for (const guess of this.guesses) {
      guess.gain = guess.right ? guess.value + wrong * R.gift * this.factor : 0;
      this.board.add(guess.slot, guess.gain);
      this.tally.count(guess.slot, guess.right ? 'richtig' : 'falsch');
      if (guess.right && guess.value === R.most * this.factor)
        this.tally.count(guess.slot, 'blitz');
    }
    return this.guesses.map((guess) => ({ type: 'result', guess }));
  }
}
