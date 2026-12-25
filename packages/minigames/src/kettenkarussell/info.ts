import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kettenkarussell (MG-140, CHAOS-107): Das Karussell dreht alle im Kreis, der Stick schwingt den
 * eigenen Sitz weiter hinaus, hinein, vor oder zurück. Kniff: Wer zuerst am Ring ist, bekommt ihn,
 * aber zu dicht an einem anderen verheddern sich die Ketten.
 */
export const KETTENKARUSSELL_INFO: MinigameInfo = {
  id: 'kettenkarussell',
  category: 'physics',
  title: 'Kettenkarussell',
  tagline: 'Einmal rund, bitte. Und noch einmal!',
  instructions: [
    'Schwing deinen Sitz mit dem Stick auf die Höhe der Ringe.',
    'Drück A, wenn du an einem Ring vorbeifliegst, und schnapp ihn.',
    'Fliegst du jemandem zu nah, verheddern sich eure Ketten.',
  ],
  controls: { joystick: 'Schwingen', a: 'Ring greifen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Ringe',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
