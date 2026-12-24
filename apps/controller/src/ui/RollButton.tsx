import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { ChoiceView } from '../board/prompt.ts';
import { createShakeLoop, type ShakeLoop } from '../input/shake.ts';
import { ChoiceFace } from './board.tsx';
import { showShake } from './showShake.ts';
import { useInterruption, useStableCallback } from './useInterruption.ts';
import { shakeVibration, THROW_VIBRATION, vibrate } from './vibrate.ts';

/** Der `click` nach dem Loslassen gehört zum selben Wurf. */
const CLICK_AFTER_THROW_MS = 500;

/** Hinweis im Würfelknopf: erst halten und wackeln, dann loslassen. */
export function RollHint() {
  return (
    <span className="choice-detail roll-hint ui-text">
      <span className="roll-hint-idle">Halten und wackeln!</span>
      <span className="roll-hint-held">Loslassen zum Werfen!</span>
    </span>
  );
}

export interface RollButtonProps {
  readonly choice: ChoiceView;
  readonly locked: boolean;
  readonly chosen: boolean;
  readonly onShake: (power: number) => void;
  readonly onThrow: () => void;
}

/**
 * Würfelknopf am iPhone (CHAOS-263): halten und wackeln schüttelt den Würfel auf dem großen
 * Bildschirm, Loslassen wirft ihn. Ein kurzer Tipp, die Tastatur und Bedienungshilfen
 * (`click`) werfen direkt.
 */
export function RollButton({ choice, locked, chosen, onShake, onThrow }: RollButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const loop = useRef<ShakeLoop | null>(null);
  const thrownAt = useRef(-Infinity);
  const [held, setHeld] = useState(false);
  const shake = useStableCallback(onShake);

  useEffect(() => {
    const created = createShakeLoop({
      send: shake,
      onPower: (power) => {
        showShake(ref.current, power);
        const pulse = shakeVibration(power);
        if (pulse) vibrate(pulse);
      },
    });
    loop.current = created;
    return () => {
      created.cancel();
      loop.current = null;
    };
  }, [shake]);

  const cancel = () => {
    loop.current?.cancel();
    setHeld(false);
  };
  useInterruption(cancel);

  const point = (event: ReactPointerEvent) => ({ x: event.clientX, y: event.clientY });

  return (
    <button
      ref={ref}
      type="button"
      className={`choice-button choice-main tone-${choice.tone} roll-button`}
      data-testid={`choice-${choice.id}`}
      data-option={choice.id}
      data-chosen={chosen ? 'true' : 'false'}
      data-pressed={held ? 'true' : 'false'}
      data-shaking="false"
      disabled={locked}
      style={{ '--shake': 0 } as CSSProperties}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        // Der Finger darf beim Wackeln vom Knopf rutschen und wirft trotzdem.
        event.currentTarget.setPointerCapture(event.pointerId);
        loop.current?.press(point(event));
        setHeld(true);
      }}
      onPointerMove={(event) => {
        if (held && event.isPrimary) loop.current?.move(point(event));
      }}
      onPointerUp={(event) => {
        if (!held || !event.isPrimary) return;
        loop.current?.release();
        setHeld(false);
        thrownAt.current = performance.now();
        vibrate(THROW_VIBRATION);
        onThrow();
      }}
      onPointerCancel={cancel}
      onClick={() => {
        if (performance.now() - thrownAt.current < CLICK_AFTER_THROW_MS) return;
        onThrow();
      }}
    >
      <ChoiceFace choice={choice} hint={<RollHint />} />
    </button>
  );
}
