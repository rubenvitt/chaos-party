/**
 * Zubehör der reinen Logik, das jedes Spiel gleich angelegt hat (CHAOS-245): Spielzeit, Punkte,
 * Zählung für Höhepunkte und das Ende nach Zeit. Freiwillig und **ohne Spielregeln** (README
 * §5.5): `step`, Eingaben, Wertung und Höhepunkt-Sätze schreibt das Spiel. Wer anders endet oder
 * anders zählt (Konto, Runden), legt seine Teile weiter selbst an.
 */
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { MatchClock } from './clock.ts';
import { EventTally, buildHighlights, tallyFacts, type HighlightRule } from './highlights.ts';
import { Scoreboard } from './scoreboard.ts';

export abstract class MatchRules<K extends string = string> {
  readonly clock: MatchClock;
  readonly board: Scoreboard;
  readonly tally = new EventTally<K>();
  /** Vorlagen der Höhepunkte dieses Spiels. */
  protected abstract readonly highlightRules: readonly HighlightRule[];

  constructor(
    readonly slots: readonly Slot[],
    protected readonly rng: MinigameRng,
    timeLimitMs: number,
    finaleS = 0,
  ) {
    this.clock = new MatchClock(timeLimitMs, finaleS);
    this.board = new Scoreboard(slots);
  }

  get finished(): boolean {
    return this.clock.expired;
  }

  /** Weitere Merkmale für die Höhepunkte neben `tally` (z. B. Punkte), je Slot. */
  protected facts(): Readonly<Record<string, (slot: Slot) => number>> {
    return {};
  }

  highlights(names: ReadonlyMap<Slot, string>): string[] {
    const facts = tallyFacts(this.slots, names, this.tally, this.facts());
    return buildHighlights(this.highlightRules, facts);
  }
}
