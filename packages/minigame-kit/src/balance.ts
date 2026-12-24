/**
 * Neige-Modell (rein, CHAOS-101, ADR-021 Nachtrag 12): Etwas steht auf der Kippe und kippt immer
 * schneller, je schiefer es steht. Was es anstößt, was dagegen hilft und was ein Sturz kostet,
 * schreibt jedes Spiel selbst.
 */

export interface LeanState {
  /** 0 = aufrecht, −1 bzw. 1 = gekippt. */
  lean: number;
  /** Tempo des Kippens je Sekunde. */
  rate: number;
}

export interface LeanRules {
  /** Wie stark die Schieflage sich selbst verstärkt (1/s²). */
  readonly pull: number;
  /** Bremst das Kippen (1/s). */
  readonly damping: number;
}

export function upright(): LeanState {
  return { lean: 0, rate: 0 };
}

/** Ein Schritt mit `push` (1/s²) von außen; `true`, wenn es gekippt ist. */
export function stepLean(state: LeanState, push: number, dt: number, rules: LeanRules): boolean {
  state.rate += (state.lean * rules.pull + push - state.rate * rules.damping) * dt;
  state.lean = Math.max(-1, Math.min(1, state.lean + state.rate * dt));
  return Math.abs(state.lean) >= 1;
}

/** Wohin es in `inS` Sekunden ungefähr gekippt ist (für Bots und Warnungen). */
export function leanAhead(state: LeanState, inS: number): number {
  return state.lean + state.rate * inS;
}
