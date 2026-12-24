/** Vibriert, wo der Browser es kann und darf (iOS-Safari kennt die API nicht). */
export function vibrate(pattern: readonly number[]) {
  try {
    // Vor der ersten Berührung verbietet Chrome Vibration und meldet einen Konsolenfehler.
    const activation = (navigator as Partial<Pick<Navigator, 'userActivation'>>).userActivation;
    if (activation?.hasBeenActive === false) return;
    const run = (navigator as Partial<Pick<Navigator, 'vibrate'>>).vibrate;
    run?.call(navigator, [...pattern]);
  } catch {
    // Kein Vibrationsmotor oder vom Browser verboten.
  }
}

/** Vibration beim Loslassen: der Wurf. */
export const THROW_VIBRATION: readonly number[] = [35];

/** Kurzer Schlag je Takt, solange der Würfel geschüttelt wird (CHAOS-263). */
export function shakeVibration(power: number): readonly number[] | null {
  return power < 0.12 ? null : [Math.round(6 + 16 * power)];
}
