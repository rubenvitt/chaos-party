/**
 * Gemeinsam gegen das Chaos (CHAOS-112, rein): das gemeinsame Ziel für Spiele der Spielform
 * `koop`. **Ohne Spielregeln** (README §5.5): Was der Gruppe hilft und was man für sich selbst
 * behält, schreibt jedes Spiel.
 *
 * Alle zusammen erreichen eine Stufe von 0 bis 3, und die Stufe bestimmt, wie viele Münzen es für
 * alle gibt. Die eigenen Punkte entscheiden nur, wer davon am meisten bekommt. Wer die Gruppe
 * hängen lässt, gewinnt also den ersten Platz bei einer kleineren Beute.
 */
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { DOZE_S } from './pair.ts';
import { MatchRules } from './rules.ts';

/** Gemeinsamer Stand, ab dem Stufe 1, 2 und 3 geschafft sind (aufsteigend). */
export type CoopGoals = readonly [first: number, second: number, third: number];

/** Werte zu zweit, zu dritt und zu viert. */
export type PerCrew<T> = readonly [two: T, three: T, four: T];

export type CoopTier = 0 | 1 | 2 | 3;

export function tierOf(stand: number, goals: CoopGoals): CoopTier {
  return goals.filter((goal) => stand >= goal).length as CoopTier;
}

export abstract class CoopRules<K extends string = string> extends MatchRules<K> {
  /** Ziele je Personenzahl. */
  protected abstract readonly goals: PerCrew<CoopGoals>;
  /** Wort vor dem gemeinsamen Stand im HUD (≤ 9 Zeichen). */
  protected readonly sharedName: string = 'Zusammen';
  /** Der Stand fängt oben an und sinkt: Dann gilt es, die Stufe zu halten. */
  protected readonly sinks: boolean = false;
  private readonly stirredAt = new Map<Slot, number>();
  private readonly holding = new Set<Slot>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, finaleS = 0) {
    super(slots, rng, timeLimitMs, finaleS);
  }

  /** Gemeinsamer Stand, je höher, desto besser für alle. */
  abstract get shared(): number;

  /** Erreichte Stufe, wäre jetzt Schluss. */
  get tier(): CoopTier {
    return tierOf(this.shared, this.perCrew(this.goals));
  }

  /** Stand und nächstes Ziel als Satz für das HUD (≤ 32 Zeichen). */
  get sharedText(): string {
    const { sharedName, tier } = this;
    const goal: number | undefined = [...this.perCrew(this.goals)][tier];
    const stand = `${sharedName} ${String(Math.floor(this.shared))}`;
    if (this.sinks && tier > 0) return `${stand}, haltet Stufe ${String(tier)}!`;
    return goal === undefined
      ? `${stand}, alles geschafft!`
      : `${stand}, Stufe ${String(tier + 1)} bei ${String(goal)}`;
  }

  /** Wert zur Zahl der Personen. */
  protected perCrew<T>(values: PerCrew<T>): T {
    return values[Math.min(2, Math.max(0, this.slots.length - 2)) as 0 | 1 | 2];
  }

  /** Eingabe merken. `held`: Stick ausgelenkt oder Knopf gehalten, das gilt bis zum Loslassen. */
  protected stir(slot: Slot, held = false): void {
    this.stirredAt.set(slot, this.clock.time);
    if (held) this.holding.add(slot);
    else this.holding.delete(slot);
  }

  /** Macht die Person gerade mit (Eingabe in den letzten `DOZE_S` Sekunden)? */
  awake(slot: Slot): boolean {
    return this.holding.has(slot) || this.clock.time - (this.stirredAt.get(slot) ?? 0) < DOZE_S;
  }
}
