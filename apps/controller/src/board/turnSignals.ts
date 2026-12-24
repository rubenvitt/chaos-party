/**
 * Signale zum eigenen Zug (CHAOS-261): Wer dran ist, soll es merken, ohne aufs Handy zu
 * schauen. Rein, ohne DOM: Hier steht nur, **wann** welches Signal fällig ist; Ton, Vibration
 * und Einblendung macht `ui/useTurnSignals.ts`.
 *
 * Angriffe (Reaktions-Prompts) behalten ihr eigenes Signal (`alertTone.ts`, CHAOS-122).
 */
import type { GamePhaseName, SlotNumber } from '@chaos-party/protocol';
import type { PendingChoice, SlotContext } from '../state/reducer.ts';
import { isLocked, ownPrompt } from './prompt.ts';

/** `turn` = Zug beginnt, `decide` = Entscheidung offen, `nudge` = Erinnerung, `sent` = Tipp zählt. */
export type TurnCue = 'turn' | 'decide' | 'nudge' | 'sent';

/** Erinnerungen, solange die eigene Entscheidung offen ist (ms ab Erscheinen), danach Ruhe. */
export const NUDGE_AFTER_MS: readonly number[] = [8_000, 20_000, 40_000];

/** Vibrationsmuster je Signal (Android; iOS-Safari kennt keine Vibration). */
export const CUE_VIBRATION: Readonly<Record<TurnCue, readonly number[]>> = {
  turn: [140, 70, 140, 70, 240],
  decide: [70],
  nudge: [120, 80, 120],
  sent: [25],
};

const TURN_PHASES: ReadonlySet<GamePhaseName> = new Set([
  'turn-start',
  'roll',
  'choose-target',
  'move',
  'choose-path',
  'trophy-offer',
  'space-event',
  'reaction-window',
]);

/** Kennung des eigenen Zugs (`<Runde>:<Platz>`) oder `null`, wenn gerade jemand anderes dran ist. */
export function ownTurnKey(context: SlotContext | undefined, slot: SlotNumber): string | null {
  if (context?.layout !== 'board') return null;
  const board = context.board;
  if (!board || board.paused || board.activeSlot !== slot) return null;
  return TURN_PHASES.has(board.gamePhase) ? `${String(board.round)}:${String(slot)}` : null;
}

/** Stand, aus dem sich die Signale ergeben. */
export interface TurnMoment {
  readonly turnKey: string | null;
  /** Eigene offene Entscheidung (ohne Angriffe) oder `null`. */
  readonly promptId: number | null;
  /** `true` beim „Weiter“ am Zugende: zählt als Quittung, nicht als neue Aufgabe. */
  readonly quiet: boolean;
  /** Wahl gesendet, noch unbestätigt. */
  readonly locked: boolean;
}

export const NO_TURN: TurnMoment = { turnKey: null, promptId: null, quiet: false, locked: false };

export function turnMoment(
  context: SlotContext | undefined,
  slot: SlotNumber,
  pending: PendingChoice | undefined,
): TurnMoment {
  const prompt = ownPrompt(context, slot);
  const own = prompt && prompt.info.kind !== 'reaction' ? prompt : undefined;
  return {
    turnKey: ownTurnKey(context, slot),
    promptId: own?.info.id ?? null,
    quiet: own?.info.kind === 'continue',
    locked: own !== undefined && isLocked(own, pending),
  };
}

/** Signal beim Wechsel von `before` zu `now`, höchstens eins (der Zugbeginn geht vor). */
export function cueFor(before: TurnMoment, now: TurnMoment): TurnCue | null {
  if (now.turnKey !== null && now.turnKey !== before.turnKey) return 'turn';
  if (now.promptId === null) return null;
  if (now.promptId !== before.promptId) return now.locked || now.quiet ? null : 'decide';
  return now.locked && !before.locked ? 'sent' : null;
}
