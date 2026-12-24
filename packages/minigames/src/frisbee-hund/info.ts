import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Frisbee-Hund (MG-064, CHAOS-100): die Frisbee im Flug zum eigenen Hund lenken. Kniff: Der Hund
 * springt nur nach Kurven, und Würstchen lenken die Hunde der anderen ab.
 */
export const FRISBEE_HUND_INFO: MinigameInfo = {
  id: 'frisbee-hund',
  category: 'hybrid',
  title: 'Frisbee-Hund',
  tagline: 'Er fängt nur Würfe mit Stil.',
  instructions: [
    'Wirf mit A und lenk die Scheibe im Flug zu deinem Hund.',
    'Er springt nur, wenn sie eine schöne Kurve fliegt.',
    'Drück im Flug noch mal A, dann lockt eine Wurst fremde Hunde.',
  ],
  controls: { joystick: 'Zielen, Lenken', a: 'Wurf, Würstchen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zielen-werfen',
  ipadZone: true,
};
