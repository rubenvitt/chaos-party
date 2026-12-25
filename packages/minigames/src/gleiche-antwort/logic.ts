/**
 * Gleiche Antwort (MG-118) – reine Logik. Eine Frage, vier Antworten, und gesucht ist nicht die
 * richtige, sondern die, die auch die anderen nehmen. Jeder hat dazu heimlich einen Liebling, der
 * extra zählt, wenn er gewinnt. Reinreden ist ausdrücklich erlaubt.
 */
import { voteMs, VoteRules, type HighlightRule, type VoteScript } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { QUESTIONS, type Question } from './questions.ts';

export const ANSWERS = ['eins', 'zwei', 'drei', 'vier'] as const;
export type AnswerId = (typeof ANSWERS)[number];
export type AnswerPicks = ReadonlyMap<Slot, AnswerId | null>;

export const ANTWORT_SCRIPT = {
  rounds: 8,
  leadS: 1.6,
  phases: [
    { name: 'antworten', s: 4, ask: true },
    { name: 'zeigen', s: 1.8 },
  ],
} as const satisfies VoteScript<string>;
export const ANTWORT_MS = voteMs(ANTWORT_SCRIPT);

export const ANTWORT_RULES = {
  /** Zuschlag, wenn die eigene Lieblingsantwort dabei gewinnt. */
  favourite: 1,
  /** Herzen des Publikums: zwei Antworten liegen gleichauf vorn. */
  hearts: [3, 3, 1, 0],
} as const;

export type AntwortEvent =
  { readonly type: 'question' } | { readonly type: 'answers'; readonly together: readonly Slot[] };

type Fact = 'einig' | 'liebling' | 'allein';

export class AntwortLogic extends VoteRules<'antworten' | 'zeigen', AnswerId, AntwortEvent, Fact> {
  protected readonly highlightRules: readonly HighlightRule[] = [
    {
      kind: 'top',
      stat: 'liebling',
      min: 2,
      text: (n, v) => `${n} setzt ${v} Mal den Liebling durch.`,
    },
    { kind: 'top', stat: 'einig', min: 5, text: (n) => `${n} weiß genau, was alle denken.` },
    { kind: 'top', stat: 'allein', min: 3, text: (n) => `${n} hat einen ganz eigenen Geschmack.` },
  ];
  question: Question;
  /** Herzen des Publikums je Antwort (für alle sichtbar). */
  hearts: readonly number[] = [0, 0, 0, 0];
  shown: AnswerPicks = new Map();
  together: readonly Slot[] = [];
  readonly #favourites = new Map<Slot, AnswerId>();
  private readonly deck: Question[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, ANTWORT_SCRIPT);
    this.deck = [...QUESTIONS];
    this.question = rng.pick(QUESTIONS);
  }

  /** Lieblingsantwort, nur für diesen Platz selbst. */
  favouriteOf(slot: Slot): AnswerId | null {
    return this.#favourites.get(slot) ?? null;
  }

  menu(slot: Slot) {
    const favourite = this.favouriteOf(slot);
    return ANSWERS.map((id, index) => {
      const { icon = '', label = '' } = this.question.answers[index] ?? {};
      return { id, icon: id === favourite ? `${icon}⭐` : icon, label };
    });
  }

  protected prompt(): string {
    return this.question.text;
  }

  /** So viele haben diese Antwort genommen. */
  size(id: AnswerId | null | undefined, picks: AnswerPicks): number {
    return id ? [...picks.values()].filter((other) => other === id).length : 0;
  }

  /** Wer in der größten Gruppe steckt (bei zwei gleich großen Gruppen beide). */
  crowd(picks: AnswerPicks): Slot[] {
    const biggest = Math.max(...ANSWERS.map((id) => this.size(id, picks)));
    if (biggest < 2) return [];
    return this.slots.filter((slot) => this.size(picks.get(slot), picks) === biggest);
  }

  protected enter(phase: 'antworten' | 'zeigen'): AntwortEvent[] {
    if (phase === 'zeigen') return [{ type: 'answers', together: this.together }];
    const { rng } = this;
    this.question = this.deck.splice(rng.int(0, this.deck.length - 1), 1)[0] ?? this.question;
    const rest: number[] = [...ANTWORT_RULES.hearts];
    this.hearts = ANSWERS.map(() => rest.splice(rng.int(0, rest.length - 1), 1)[0] ?? 0);
    // Jeder hat einen anderen Liebling: Einig werden heißt, dass jemand nachgibt.
    const free: AnswerId[] = [...ANSWERS];
    for (const slot of this.slots) {
      this.#favourites.set(slot, free.splice(rng.int(0, free.length - 1), 1)[0] ?? 'eins');
    }
    this.shown = new Map();
    this.together = [];
    return [{ type: 'question' }];
  }

  protected decide(_phase: string, picks: AnswerPicks): void {
    this.shown = picks;
    this.together = this.crowd(picks);
    for (const slot of this.slots) {
      if (!this.together.includes(slot)) {
        this.tally.count(slot, 'allein');
        continue;
      }
      const liked = picks.get(slot) === this.favouriteOf(slot);
      this.pay(
        slot,
        (this.size(picks.get(slot), picks) + (liked ? ANTWORT_RULES.favourite : 0)) * this.factor,
      );
      this.tally.count(slot, 'einig');
      if (liked) this.tally.count(slot, 'liebling');
    }
  }
}
