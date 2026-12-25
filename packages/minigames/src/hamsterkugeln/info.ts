import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Hamsterkugeln (MG-139, CHAOS-107): Jede Figur läuft in ihrer eigenen Kugel (echte Physik), rollt
 * Körner ein und braucht Schwung für die Rampe zur goldenen Nuss. Kniff: Wer beim Zusammenstoß
 * langsamer ist, verliert Körner.
 */
export const HAMSTERKUGELN_INFO: MinigameInfo = {
  id: 'hamsterkugeln',
  category: 'physics',
  title: 'Hamsterkugeln',
  tagline: 'Laufen, rollen, auf nichts mehr achten!',
  instructions: [
    'Roll über die Körner, dann gehören sie dir.',
    'Nimm Schwung für die Rampe, oben wartet eine goldene Nuss.',
    'Kracht es richtig, verliert der Langsamere ein paar Körner.',
  ],
  controls: { joystick: 'Rollen', a: null, b: null },
  durationMs: 40_000,
  physics: true,
  scoring: 'higher',
  scoreUnit: 'Körner',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
