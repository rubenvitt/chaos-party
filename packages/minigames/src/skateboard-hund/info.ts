import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Skateboard-Hund (MG-136, CHAOS-107): Jeder Hund hat seine eigene Halfpipe. Kniff: A genau an der
 * Kante gibt Höhe, der Stick dreht, und nur wer gerade landet, bekommt die Punkte und nimmt den
 * Schwung in den nächsten Sprung mit.
 */
export const SKATEBOARD_HUND_INFO: MinigameInfo = {
  id: 'skateboard-hund',
  category: 'physics',
  title: 'Skateboard-Hund',
  tagline: 'Wer schief landet, landet auf dem Bauch.',
  instructions: [
    'Drück A genau an der Kante, dann fliegst du richtig hoch.',
    'Dreh dich in der Luft mit dem Stick, jede Drehung zählt.',
    'Land gerade auf dem Brett, sonst gibt es einen Bauchklatscher.',
  ],
  controls: { joystick: 'Drehen', a: 'Abspringen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
