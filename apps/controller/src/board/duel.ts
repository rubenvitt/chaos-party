/**
 * Münzklau-Duell am Controller (CHAOS-262, ADR-025): Der Dieb drückt so schnell er kann, das
 * Opfer drückt dagegen. Rein, ohne DOM: Der Server entscheidet Ablauf, Zählung und Ausgang
 * (`board.duel`), hier entstehen nur Texte und Anteile für iPhone und iPad-Zone.
 */
import type { Button, ControllerDuelInfo, SlotNumber } from '@chaos-party/protocol';
import type { SlotContext } from '../state/reducer.ts';
import type { PromptClock } from './countdown.ts';

/** Fristen des Duells auf der Uhr der Empfangszeit (nur Anzeige). */
export interface DuelTimer {
  readonly startsAt: number;
  readonly endsAt: number;
  readonly introMs: number;
}

/** Fristen aus einem neuen Kontext; die längste gesehene Ansage bleibt die Balkenlänge. */
export function activateDuel(
  info: ControllerDuelInfo,
  previous: DuelTimer | undefined,
  receivedAt: number,
): DuelTimer {
  return {
    startsAt: receivedAt + info.startsInMs,
    endsAt: receivedAt + info.remainingMs,
    introMs: Math.max(previous?.introMs ?? 0, info.startsInMs),
  };
}

export type DuelStage = 'intro' | 'mash' | 'result';

export interface DuelView {
  readonly role: ControllerDuelInfo['role'];
  readonly stage: DuelStage;
  readonly title: string;
  readonly lead: string;
  readonly opponent: SlotNumber;
  /** Eigene Drücker und die der Gegenseite. */
  readonly own: number;
  readonly other: number;
  /** Eigener Anteil am Tauziehen 0…1; ohne Drücker genau die Mitte. */
  readonly share: number;
  /** Ausgang aus eigener Sicht; `null` = läuft noch. */
  readonly outcome: 'good' | 'bad' | null;
  readonly timer: PromptClock | null;
}

function coins(count: number): string {
  return count === 1 ? '1 Münze' : `${String(count)} Münzen`;
}

function texts(duel: ControllerDuelInfo, stage: DuelStage): { title: string; lead: string } {
  const { role, opponent, amount, stake } = duel;
  const thief = role === 'attacker';
  if (stage === 'intro') {
    return thief
      ? { title: 'Gleich klauen!', lead: `Tippe schneller als ${opponent.name}.` }
      : { title: `${opponent.name} will klauen!`, lead: 'Tippe schneller und halt dagegen.' };
  }
  if (stage === 'mash') {
    return thief
      ? { title: 'Schnell tippen!', lead: `Beute: ${String(amount)} von ${coins(stake)}` }
      : { title: 'Halt fest!', lead: `In Gefahr: ${String(amount)} von ${coins(stake)}` };
  }
  if (duel.result === 'shield') {
    return thief
      ? { title: 'Schild!', lead: `${opponent.name} hat alles behalten.` }
      : { title: 'Abgewehrt!', lead: 'Dein Schild hat alle Münzen gerettet.' };
  }
  if (thief) {
    return amount > 0
      ? { title: `${coins(amount)} geklaut!`, lead: `Von ${opponent.name}.` }
      : { title: 'Nichts erwischt!', lead: `${opponent.name} hat alles festgehalten.` };
  }
  if (amount === 0) return { title: 'Alles gerettet!', lead: `${opponent.name} geht leer aus.` };
  // Mehr als die Hälfte gehalten: das Gerettete zuerst nennen.
  if (amount * 2 <= stake) {
    return {
      title: `${coins(stake - amount)} gerettet!`,
      lead: `${opponent.name} bekommt nur ${String(amount)}.`,
    };
  }
  return {
    title: `${coins(amount)} weg!`,
    lead: amount < stake ? `${coins(stake - amount)} hast du gerettet.` : 'Nächstes Mal schneller!',
  };
}

export function describeDuel(
  context: Pick<SlotContext, 'board' | 'duelTimer'> | undefined,
): DuelView | null {
  const duel = context?.board?.duel;
  if (!duel) return null;
  const stage = duel.result !== undefined ? 'result' : duel.startsInMs > 0 ? 'intro' : 'mash';
  const total = duel.presses + duel.opponentPresses;
  const clock = context.duelTimer;
  const good = duel.role === 'attacker' ? duel.amount > 0 : duel.amount * 2 <= duel.stake;
  return {
    role: duel.role,
    stage,
    ...texts(duel, stage),
    opponent: duel.opponent.slot,
    own: duel.presses,
    other: duel.opponentPresses,
    share: total === 0 ? 0.5 : duel.presses / total,
    outcome: stage === 'result' ? (good ? 'good' : 'bad') : null,
    timer:
      clock === undefined || stage === 'result'
        ? null
        : stage === 'intro'
          ? { deadlineAt: clock.startsAt, totalMs: clock.introMs }
          : { deadlineAt: clock.endsAt, totalMs: duel.playMs },
  };
}

/** Beschriftung der Duell-Knöpfe: A drückt, B ist das Schild des Opfers. */
export function duelButtonLabels(duel: ControllerDuelInfo): Readonly<Record<Button, string>> {
  return { a: duel.role === 'attacker' ? 'Klauen!' : 'Festhalten!', b: 'Schild!' };
}

/**
 * Kennung für den Hinweiston des Opfers, sonst `null`. Negativ, damit sie nie mit einer
 * Prompt-ID zusammenfällt; je Runde und Dieb gibt es höchstens ein Duell.
 */
export function duelAlertId(context: Pick<SlotContext, 'board'> | undefined): number | null {
  const board = context?.board;
  if (board?.duel?.role !== 'target' || board.duel.result !== undefined) return null;
  return -(board.round * 10 + board.duel.opponent.slot);
}
