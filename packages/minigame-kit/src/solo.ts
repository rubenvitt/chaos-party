/**
 * Einer gegen alle (CHAOS-110, rein): Rollen und Wertung nach Seiten für Spiele der Spielform
 * `1v3` samt Ersatz zu dritt und zu zweit. **Ohne Spielregeln** (README §5.5): Was die Einzelne
 * tut und wofür es Punkte gibt, schreibt jedes Spiel.
 *
 * Gewertet wird die Summe je Seite: Die Punkte der Einzelnen gegen alle Punkte der anderen
 * zusammen. So stimmt die Anzeige je Person mit dem Ausgang überein. `perRival` gibt den Wert
 * passend zur Zahl der Gegner (Vorteil gegen drei, Ausgleich gegen einen).
 */
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';
import type { Bounds } from './geometry.ts';
import { resolveBumps, type WalkerState, type WalkRules } from './movement.ts';
import { MatchRules } from './rules.ts';

/** Werte gegen einen, zwei und drei Gegner. */
export type PerRival<T> = readonly [one: T, two: T, three: T];

export abstract class SoloRules<K extends string = string> extends MatchRules<K> {
  readonly solo: Slot;
  /** Die anderen, in Reihenfolge der Slots. */
  readonly rest: readonly Slot[];

  constructor(
    slots: readonly Slot[],
    rng: MinigameRng,
    timeLimitMs: number,
    solo: Slot = slots[0] ?? 1,
    finaleS = 0,
  ) {
    super(slots, rng, timeLimitMs, finaleS);
    this.solo = solo;
    this.rest = slots.filter((slot) => slot !== solo);
  }

  isSolo(slot: Slot): boolean {
    return slot === this.solo;
  }

  /** Punkte der Einzelnen und Summe der anderen. */
  get sides(): readonly [solo: number, rest: number] {
    return [this.board.get(this.solo), this.rest.reduce((sum, s) => sum + this.board.get(s), 0)];
  }

  /** Seite, die vorn liegt (Index wie `MinigameTeams.teams`), oder `null` bei Gleichstand. */
  get winner(): 0 | 1 | null {
    const [solo, rest] = this.sides;
    if (solo === rest) return null;
    return solo > rest ? 0 : 1;
  }

  /** Wert zur Zahl der Gegner. */
  protected perRival<T>(values: PerRival<T>): T {
    return values[Math.min(2, Math.max(0, this.rest.length - 1)) as 0 | 1 | 2];
  }
}

/** Laufregeln ohne Hechten. */
export const strollRules = (speed: number): WalkRules => ({
  speed,
  dashFactor: 1,
  dashS: 0,
  dashCooldownS: 0,
});

/** Schiebt Läufer sanft auseinander: kein Rempeln, keine Betäubung, keine Ereignisse. */
export function keepApart(
  walkers: readonly WalkerState[],
  bodyRadius: number,
  bounds: Bounds,
): void {
  // Ohne Hechten entsteht kein Ereignis, also wird `slot` nie gelesen.
  resolveBumps(
    walkers as readonly (WalkerState & { readonly slot: Slot })[],
    0,
    { bodyRadius, knockback: 0, stunS: 0 },
    bounds,
  );
}

/** Spielstand beider Seiten als Satz für das HUD (≤ 32 Zeichen). */
export function sidesBanner([solo, rest]: readonly [number, number]): string {
  return `Allein ${String(solo)}, die anderen ${String(rest)}`;
}
