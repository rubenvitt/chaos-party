import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Drachensteigen (MG-138, CHAOS-107): den Drachen im Wind gerade halten. Kniff: Nur wer gerade am
 * höchsten fliegt, sammelt schnell Punkte, und wer dabei dem Nachbarn zu nahe kommt, verheddert
 * sich mit ihm.
 */
export const DRACHENSTEIGEN_INFO: MinigameInfo = {
  id: 'drachensteigen',
  category: 'hybrid',
  title: 'Drachensteigen',
  tagline: 'Wer hoch hinaus will, muss gegenhalten.',
  instructions: [
    'Halte deinen Drachen mit dem Stick gerade, dann steigt er.',
    'Im Aufwind geht es ganz nach oben, und Höhe bringt Punkte.',
    'Kommst du einem Nachbarn zu nah, verheddern sich die Leinen.',
  ],
  controls: { joystick: 'Gegenlenken', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
