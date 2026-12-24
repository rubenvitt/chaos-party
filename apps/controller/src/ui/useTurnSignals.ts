/**
 * Zugbeginn und offene Entscheidung spürbar machen (CHAOS-261), gemeinsam für iPhone
 * (`SlotController`) und iPad-Zone (`ZoneBoard`): Ton, Vibration, Erinnerung. Die Einblendung
 * dazu ist `TurnFlare` (`turn.tsx`).
 */
import { useEffect, useRef, useState } from 'react';
import type { SlotNumber } from '@chaos-party/protocol';
import {
  CUE_VIBRATION,
  cueFor,
  NO_TURN,
  NUDGE_AFTER_MS,
  turnMoment,
  type TurnCue,
} from '../board/turnSignals.ts';
import type { PendingChoice, SlotContext } from '../state/reducer.ts';
import { useAlertTone } from './alertToneContext.ts';

function vibrate(pattern: readonly number[]) {
  try {
    // Vor der ersten Berührung verbietet Chrome Vibration und meldet einen Konsolenfehler.
    const activation = (navigator as Partial<Pick<Navigator, 'userActivation'>>).userActivation;
    if (activation?.hasBeenActive === false) return;
    const run = (navigator as Partial<Pick<Navigator, 'vibrate'>>).vibrate;
    run?.call(navigator, [...pattern]);
  } catch {
    // Kein Vibrationsmotor oder vom Browser verboten (iOS-Safari kennt die API nicht).
  }
}

export interface TurnSignals {
  /** Kennung des eigenen Zugs oder `null`. */
  readonly turnKey: string | null;
  /** Wie oft an die offene Entscheidung erinnert wurde (0 = noch gar nicht). */
  readonly nudges: number;
}

/** Spielt die Signale eines Platzes und zählt die Erinnerungen. */
export function useTurnSignals(
  context: SlotContext | undefined,
  slot: SlotNumber,
  pending: PendingChoice | undefined,
): TurnSignals {
  const tone = useAlertTone();
  const { turnKey, promptId, quiet, locked } = turnMoment(context, slot, pending);
  const last = useRef(NO_TURN);
  const [nudged, setNudged] = useState<{ promptId: number; count: number } | null>(null);

  useEffect(() => {
    const now = { turnKey, promptId, quiet, locked };
    const cue: TurnCue | null = cueFor(last.current, now);
    last.current = now;
    if (cue === null) return;
    tone?.cue(cue);
    vibrate(CUE_VIBRATION[cue]);
  }, [turnKey, promptId, quiet, locked, tone]);

  useEffect(() => {
    if (promptId === null || locked) return;
    const timers = NUDGE_AFTER_MS.map((ms, i) =>
      setTimeout(() => {
        setNudged({ promptId, count: i + 1 });
        tone?.cue('nudge');
        vibrate(CUE_VIBRATION.nudge);
      }, ms),
    );
    return () => {
      timers.forEach(clearTimeout);
    };
  }, [promptId, locked, tone]);

  return {
    turnKey,
    nudges: nudged?.promptId === promptId && !locked ? nudged.count : 0,
  };
}
