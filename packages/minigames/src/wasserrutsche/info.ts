import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wasserrutsche (MG-087, CHAOS-102): vier Rinnen, viele Kurven. Kniff: Wer liegt, ist schnell, und
 * wer in einer scharfen Kurve zu schnell ist, fliegt hinaus. Oben am Rand spritzt der Schwung.
 */
export const WASSERRUTSCHE_INFO: MinigameInfo = {
  id: 'wasserrutsche',
  category: 'physics',
  title: 'Wasserrutsche',
  tagline: 'Rutschen im Liegen auf eigene Gefahr. Also los!',
  instructions: [
    'Stick hoch macht dich lang und schnell, Stick runter bremst.',
    'Lehn dich in die Kurve, sonst fliegst du in hohem Bogen raus.',
    'Drei Pfeile heißen scharfe Kurve. Spritzwasser gibt Schwung!',
  ],
  controls: { joystick: 'Lehnen & Bremsen', a: null, b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'rennen-parcours',
  ipadZone: true,
};
