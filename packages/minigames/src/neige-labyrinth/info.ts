import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Neige-Labyrinth (MG-077, CHAOS-101): eigenes Holzlabyrinth neigen, Kugel ins Ziel. Kniff: Nach und nach gehen Löcher auf, später
 * rollen zwei Kugeln unter derselben Neigung.
 */
export const NEIGE_LABYRINTH_INFO: MinigameInfo = {
  id: 'neige-labyrinth',
  category: 'physics',
  title: 'Neige-Labyrinth',
  tagline: 'Die Kugel macht, was sie will. Fast.',
  instructions: [
    'Neig dein Brett mit dem Stick und roll die Kugel ins Ziel.',
    'Beeil dich, denn jedes Ziel ist am Anfang am meisten wert.',
    'Pass auf die Löcher auf! Später rollen zwei Kugeln zugleich.',
  ],
  controls: { joystick: 'Neigen', a: null, b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'balance-stapeln',
  ipadZone: true,
};
