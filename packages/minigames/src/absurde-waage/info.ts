import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Absurde Waage (MG-143, CHAOS-108): Auf jeder Seite einer Wippe liegt etwas anderes, und jeder
 * stellt sich auf die Seite, die er für schwerer hält. Kniff: Die Vergleiche werden immer schräger
 * und immer knapper.
 */
export const ABSURDE_WAAGE_INFO: MinigameInfo = {
  id: 'absurde-waage',
  category: 'hybrid',
  title: 'Absurde Waage',
  tagline: 'Ein Elefant oder ein Berg Hamster? Endlich klärt das jemand.',
  instructions: [
    'Lauf auf die Seite der Wippe, die du für schwerer hältst.',
    'Je weiter außen du stehst, desto mehr setzt du aufs Spiel.',
    'Wer auf der leichten Seite steht, fliegt in hohem Bogen davon.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 57_350,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
