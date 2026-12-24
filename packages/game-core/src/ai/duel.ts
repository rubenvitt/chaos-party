/**
 * Münzklau-Duell der KI (CHAOS-262): Der Plan steht beim Öffnen des Duells fest (Zeiten der
 * Drücker, ggf. Schild) und hängt nur an den Strömen des KI-Platzes. So ist er unabhängig davon,
 * wie oft der Server tickt, und reagiert nicht auf das Tempo der Gegenseite.
 */
import type { Rng } from '../rng.ts';
import type { BoardAiSeat } from './seat.ts';
import type { BoardAiParams } from './strength.ts';
import { sampleDelay, sampleRange, type MsRange } from './timing.ts';

/** Vom Startsignal bis zum ersten Drücker (die Ansage zählt herunter, also schnell). */
export const DUEL_START_DELAY_MS: MsRange = [100, 400];
/** Streuung des Tempos von Duell zu Duell (Anteil, Normalverteilung, höchstens ±2 σ). */
export const DUEL_RATE_SPREAD = 0.12;
/** Streuung der Abstände zwischen zwei Drückern (±). */
const GAP_JITTER = 0.25;

/** Zeiten (ms ab Beginn der Drückphase) der Drücker bei `rate` je Sekunde. */
export function mashTimes(rng: Rng, rate: number, playMs: number): number[] {
  const u1 = 1 - rng.next();
  const u2 = rng.next();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const actual = rate * (1 + DUEL_RATE_SPREAD * Math.max(-2, Math.min(2, z)));
  if (!(actual > 0)) return [];
  const times: number[] = [];
  let at = sampleRange(rng, DUEL_START_DELAY_MS);
  while (at < playMs) {
    times.push(Math.round(at));
    at += (1000 / actual) * (1 + GAP_JITTER * (2 * rng.next() - 1));
  }
  return times;
}

export interface BoardAiDuelInput {
  readonly role: 'attacker' | 'target';
  readonly hasShield: boolean;
  readonly introMs: number;
  readonly playMs: number;
  readonly params: BoardAiParams;
}

/** Eingaben eines KI-Platzes im Duell, Zeiten in ms ab dem Öffnen (Ansage eingeschlossen). */
export interface BoardAiDuelPlan {
  readonly mashAtMs: readonly number[];
  /** Schild zu diesem Zeitpunkt; `null` = nicht (keiner da oder verschlafen). */
  readonly shieldAtMs: number | null;
}

/**
 * Mit Schild zieht die KI ihn wie im Reaktionsfenster (`reactionChance`, `reactionDelayMs`);
 * kommt er nach dem Ende, war sie zu spät. Gedrückt wird immer mit `mashRate`.
 */
export function planBoardDuel(seat: BoardAiSeat, input: BoardAiDuelInput): BoardAiDuelPlan {
  const { params } = input;
  const shield =
    input.role === 'target' && input.hasShield && seat.decision.next() < params.reactionChance;
  return {
    shieldAtMs: shield ? sampleDelay(seat.delay, params.reactionDelayMs) : null,
    mashAtMs: mashTimes(seat.delay, params.mashRate, input.playMs).map((t) => t + input.introMs),
  };
}
