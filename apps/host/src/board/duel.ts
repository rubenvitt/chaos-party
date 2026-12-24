/**
 * Münzklau-Duell auf dem Brett (CHAOS-262, ADR-025): Schnappschuss und Texte der Duell-Karte.
 * Rein, ohne React/Babylon; PC-Host und Apple-Host (`boardDirection.ts`) zeigen dasselbe.
 * Ablauf, Zählung und Ausgang entscheidet der Server (`BoardView.duel`).
 */
import type { BoardDuel, BoardEvent, BoardView, SlotNumber } from '@chaos-party/protocol';
import { coins, playerName } from './names.ts';

export type DuelStage = 'intro' | 'mash' | 'result';

export interface HudDuel {
  readonly attacker: SlotNumber;
  readonly target: SlotNumber;
  readonly presses: { readonly attacker: number; readonly target: number };
  readonly stake: number;
  /** So viele Münzen wechseln beim jetzigen Stand bzw. haben gewechselt. */
  readonly amount: number;
  readonly stage: DuelStage;
  /** Restsekunden der Ansage bzw. der Drückphase; `null` beim Ergebnis. */
  readonly seconds: number | null;
  readonly by: 'mash' | 'shield' | null;
}

export type DuelResolvedEvent = Extract<BoardEvent, { type: 'duel-resolved' }>;

/**
 * Duell zum Zeitpunkt `elapsedMs` nach Empfang des Stands. `resolved`: Das Ergebnis-Ereignis
 * läuft schon, der neue Stand steht aber noch in der Warteschlange der Regie.
 */
export function hudDuel(
  duel: BoardDuel | undefined,
  elapsedMs: number,
  resolved: DuelResolvedEvent | null,
): HudDuel | null {
  if (resolved) {
    const { attacker, target, presses, stake, amount, by } = resolved;
    return { attacker, target, presses, stake, amount, by, stage: 'result', seconds: null };
  }
  if (!duel) return null;
  const { attacker, target, presses, stake, amount, result } = duel;
  const base = { attacker, target, presses, stake, amount, by: result ?? null };
  if (result !== undefined) return { ...base, stage: 'result', seconds: null };
  const startsIn = duel.startsInMs - elapsedMs;
  const left = startsIn > 0 ? startsIn : duel.remainingMs - elapsedMs;
  return {
    ...base,
    stage: startsIn > 0 ? 'intro' : 'mash',
    seconds: Math.max(0, Math.ceil(left / 1000)),
  };
}

export function sameHudDuel(a: HudDuel | null, b: HudDuel | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.attacker === b.attacker &&
    a.target === b.target &&
    a.presses.attacker === b.presses.attacker &&
    a.presses.target === b.presses.target &&
    a.stake === b.stake &&
    a.amount === b.amount &&
    a.stage === b.stage &&
    a.seconds === b.seconds &&
    a.by === b.by
  );
}

/** Anteil des Diebs am Tauziehen 0…1; ohne Drücker genau die Mitte. */
export function duelShare(duel: HudDuel): number {
  const total = duel.presses.attacker + duel.presses.target;
  return total === 0 ? 0.5 : duel.presses.attacker / total;
}

/** Überschrift und Zeile darunter. */
export function duelText(
  duel: HudDuel,
  view: BoardView | null,
): { readonly title: string; readonly lead: string } {
  const thief = playerName(view, duel.attacker);
  const victim = playerName(view, duel.target);
  const { amount, stake } = duel;
  switch (duel.stage) {
    case 'intro':
      return { title: 'Münzklau!', lead: `${thief} gegen ${victim}: Gleich schnell tippen!` };
    case 'mash':
      return { title: 'Tippt, tippt, tippt!', lead: `In Gefahr: ${amount} von ${coins(stake)}` };
    case 'result':
      if (duel.by === 'shield') {
        return { title: 'Schild!', lead: `${victim} behält alle Münzen.` };
      }
      if (amount === 0) {
        return { title: 'Abgewehrt!', lead: `${victim} hält alle Münzen fest.` };
      }
      return {
        title: `${thief} klaut ${coins(amount)}!`,
        lead:
          amount < stake
            ? `${victim} rettet ${coins(stake - amount)}.`
            : `${victim} war zu langsam.`,
      };
  }
}
