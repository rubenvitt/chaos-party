import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Krümelkarussell (MG-004, CHAOS-94): Krümel sammeln auf einer Torte, die sich dreht. Kniff: Die
 * Fliehkraft schiebt Krümel und Figuren nach außen, und die Torte wechselt Tempo und Richtung.
 */
export const KRUEMELKARUSSELL_INFO: MinigameInfo = {
  id: 'kruemelkarussell',
  category: 'arcade',
  title: 'Krümelkarussell',
  tagline: 'Sammle Krümel, bevor sie runterrutschen!',
  instructions: [
    'Lauf einfach über die Krümel. Kirschen sind besonders viel wert.',
    'Die Torte dreht sich und schiebt alles nach außen, auch dich.',
    'Rutschst du über den Rand, verlierst du Punkte und Zeit.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 30_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
