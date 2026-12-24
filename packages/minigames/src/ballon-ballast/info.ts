import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Ballon-Ballast (MG-105, CHAOS-104): Je höher der Ballon, desto schneller sammelt er Sterne, aber
 * oben hängt ein Gewitter, das plötzlich absackt. Kniff: Abgeworfene Säcke treffen, wer darunter
 * fliegt.
 */
export const BALLON_BALLAST_INFO: MinigameInfo = {
  id: 'ballon-ballast',
  category: 'hybrid',
  title: 'Ballon-Ballast',
  tagline: 'Hoch hinaus, bis dir das Gewitter die Frisur föhnt!',
  instructions: [
    'Mit A wirfst du einen Sandsack ab. Weiter oben gibt es mehr.',
    'Mit B landest du, erst am Boden gehören die Sterne dir.',
    'Grollt die Wolke, sackt sie ab, und dein Sack trifft andere.',
  ],
  controls: { joystick: null, a: 'Sack abwerfen', b: 'Landen' },
  durationMs: 48_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Sterne',
  family: 'zocken',
  ipadZone: true,
};
