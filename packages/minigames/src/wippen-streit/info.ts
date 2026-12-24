import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wippen-Streit (MG-028, CHAOS-96): Alle auf einer Riesenwippe über dem Puddingsee, von der Seite
 * gesehen. Kniff: Punkte gibt es nur oben, am meisten ganz oben – und das Gewicht der anderen
 * entscheidet, welches Ende oben ist. Dort oben rutscht man am leichtesten ab.
 */
export const WIPPEN_STREIT_INFO: MinigameInfo = {
  id: 'wippen-streit',
  category: 'physics',
  title: 'Wippen-Streit',
  tagline: 'Ganz oben ist es am schönsten. Und am rutschigsten.',
  instructions: [
    'Nur oben gibt es Punkte. Wer am höchsten ist, kriegt doppelt.',
    'Die Wippe kippt zu den meisten. Lauf also auf die andere Seite!',
    'Mit A schubst du andere in den Pudding und kassierst dafür.',
  ],
  controls: { joystick: 'Laufen', a: 'Schubsen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
