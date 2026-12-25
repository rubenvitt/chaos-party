/**
 * Zwei gegen zwei (CHAOS-111, rein): Seiten, Partner und Wertung für Spiele der Spielform `2v2`
 * samt Ersatz zu dritt (allein gegen zwei) und zu zweit (eins gegen eins). **Ohne Spielregeln**
 * (README §5.5): Was die beiden zusammen tun, schreibt jedes Spiel.
 *
 * Gewertet wird die Summe je Seite. Wer allein ist, macht beide Aufgaben selbst, und `bySize`
 * gibt den Ausgleich dafür. Dieselbe Regel hilft, wenn jemand mitten im Spiel das Handy weglegt:
 * Nach `DOZE_S` ohne Eingabe gilt die Person als eingenickt (`awake`), und die andere übernimmt
 * ihre Aufgabe (`hands`). Sonst stünde ein Spiel mit geteilter Steuerung still.
 */
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import { MatchRules } from './rules.ts';

/** Beide Seiten, Index wie `MinigameTeams.teams`. */
export type Crews = readonly [readonly Slot[], readonly Slot[]];
export type Side = 0 | 1;

/** Wert für eins gegen eins, allein gegen zwei und zu zweit. */
export type BySize<T> = readonly [duel: T, alone: T, pair: T];

/** So lange ohne Eingabe, dann übernimmt die andere Person. */
export const DOZE_S = 4;

/** Seiten ohne Aufstellung (Vorschau, Tests): wie nach Brett-Stand in Reihenfolge der Plätze. */
export function defaultCrews(slots: readonly Slot[]): Crews {
  const [a = 1, b, c, d] = slots;
  if (d !== undefined && b !== undefined && c !== undefined)
    return [
      [a, d],
      [b, c],
    ];
  return [[a], slots.slice(1)];
}

export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

export abstract class PairRules<K extends string = string> extends MatchRules<K> {
  readonly crews: Crews;
  /** Letzte Eingabe je Platz und wer den Stick oder Knopf noch hält. */
  private readonly stirredAt = new Map<Slot, number>();
  private readonly holding = new Set<Slot>();
  /** Wer bei ungerader Punktzahl den Rest bekommt, wechselt sich ab. */
  private readonly turn: [number, number] = [0, 0];

  constructor(
    slots: readonly Slot[],
    rng: MinigameRng,
    timeLimitMs: number,
    crews: Crews = defaultCrews(slots),
    finaleS = 0,
  ) {
    super(slots, rng, timeLimitMs, finaleS);
    this.crews = crews;
  }

  sideOf(slot: Slot): Side {
    return this.crews[0].includes(slot) ? 0 : 1;
  }

  partner(slot: Slot): Slot | null {
    return this.crews[this.sideOf(slot)].find((other) => other !== slot) ?? null;
  }

  /** Eingabe merken. `held`: Stick ausgelenkt oder Knopf gehalten, das gilt bis zum Loslassen. */
  protected stir(slot: Slot, held = false): void {
    this.stirredAt.set(slot, this.clock.time);
    if (held) this.holding.add(slot);
    else this.holding.delete(slot);
  }

  awake(slot: Slot): boolean {
    return this.holding.has(slot) || this.clock.time - (this.stirredAt.get(slot) ?? 0) < DOZE_S;
  }

  /** Wer auf dieser Seite gerade mitmacht; schlafen beide, zählen beide. */
  hands(side: Side): readonly Slot[] {
    const crew = this.crews[side];
    const up = crew.filter((slot) => this.awake(slot));
    return up.length > 0 ? up : crew;
  }

  /** Punkte für eine Seite: an `by` allein oder geteilt an alle, die mitmachen. */
  protected credit(side: Side, points: number, by?: Slot): void {
    if (by !== undefined) {
      this.board.add(by, points);
      return;
    }
    const hands = this.hands(side);
    const share = Math.floor(points / hands.length);
    for (const slot of hands) this.board.add(slot, share);
    for (let rest = points - share * hands.length; rest > 0; rest--) {
      const lucky = hands[this.turn[side]++ % hands.length];
      if (lucky !== undefined) this.board.add(lucky, 1);
    }
  }

  /** Summe der Punkte je Seite. */
  get sides(): readonly [number, number] {
    const sum = (crew: readonly Slot[]) =>
      crew.reduce((all, slot) => all + this.board.get(slot), 0);
    return [sum(this.crews[0]), sum(this.crews[1])];
  }

  /** Seite, die vorn liegt, oder `null` bei Gleichstand. */
  get winner(): Side | null {
    const [a, b] = this.sides;
    if (a === b) return null;
    return a > b ? 0 : 1;
  }

  /** Wert passend zur Größe beider Seiten (Vorteil gegen zwei, Ausgleich im Duell). */
  bySize<T>(side: Side, [duel, alone, pair]: BySize<T>): T {
    if (this.crews[side].length > 1) return pair;
    return this.crews[otherSide(side)].length > 1 ? alone : duel;
  }

  /** Spielstand beider Seiten als Satz für das HUD (≤ 32 Zeichen). */
  get sidesText(): string {
    const [a, b] = this.sides.map(String) as [string, string];
    const alone = this.crews[0].length !== this.crews[1].length;
    return alone ? `Allein ${a}, zu zweit ${b}` : `Sonne ${a}, Mond ${b}`;
  }
}
