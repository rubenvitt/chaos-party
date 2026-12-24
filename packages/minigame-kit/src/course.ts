/**
 * Strecke mit Fortschritt und Zieleinlauf (rein, CHAOS-102, ADR-021 Nachtrag 13): Wer zuerst am
 * Ziel ist, gewinnt, alle anderen zählen mit dem, was sie geschafft haben. Dazu die geteilte Sicht
 * für Bahnen und das Mitziehen auf gemeinsamen Strecken. Wie man vorankommt und was einen aufhält,
 * schreibt jedes Spiel selbst.
 */
import type { Slot } from '@chaos-party/minigame-sdk';
import { MatchRules } from './rules.ts';

/** Wer auf der Strecke ist und wie weit (m, Steine, Stockwerke …). */
export interface Racer {
  readonly slot: Slot;
  distance: number;
  /** Davon mitgezogen (`pullAlong`): zählt nicht für die Wertung. */
  towed?: number;
}

export abstract class RaceRules<K extends string = string> extends MatchRules<K> {
  /** Länge der Strecke. */
  abstract readonly course: number;
  winner: Slot | null = null;

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  /**
   * Fortschritt werten, einmal am Ende jedes Schritts. Kommen zwei im selben Schritt an, zählt, wer
   * weiter ist. Liefert den Sieger genau einmal. Nur er bekommt die volle Strecke, so gibt es im
   * Ziel keinen Gleichstand.
   */
  protected settle(racers: readonly Racer[]): Slot | null {
    const { course } = this;
    let first: Racer | null = null;
    for (const racer of racers) {
      if (racer.distance >= course && racer.distance > (first?.distance ?? 0)) first = racer;
    }
    this.winner = first?.slot ?? null;
    for (const { distance, slot, towed = 0 } of racers) {
      const own = Math.min(course - 1, Math.floor(distance - towed));
      const done = slot === this.winner ? course : own;
      this.board.set(slot, Math.max(0, done));
    }
    return this.winner;
  }
}

/** Vorsprung des Ersten vor diesem Platz (0 = selbst vorn). */
export function gapToLead(racer: Racer, racers: readonly Racer[]): number {
  return Math.max(...racers.map(({ distance }) => distance)) - racer.distance;
}

/**
 * Gemeinsame Strecke, eine Kamera: Wer mehr als `maxGap` zurückliegt, wird mitgezogen und bleibt
 * so immer im Bild. Liefert, ob gerade gezogen wird. Geschenkte
 * Meter zählen nicht, gewinnen kann man trotzdem noch.
 */
export function pullAlong(racer: Racer, racers: readonly Racer[], maxGap: number): boolean {
  const behind = gapToLead(racer, racers) - maxGap;
  if (behind <= 0) return false;
  racer.distance += behind;
  racer.towed = (racer.towed ?? 0) + behind;
  return true;
}

/**
 * Geteilte Sicht für Bahnen: Abstände werden im Bild gestaucht, kleine bleiben echt, große nähern
 * sich `reach`. So ist auf jeder Bahn immer zu sehen, was gleich kommt.
 */
export function squeeze(gap: number, reach: number): number {
  return reach * Math.tanh(gap / reach);
}
