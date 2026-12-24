import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schattenraten (MG-097, CHAOS-103): Ein Schatten an der Dachbodenwand gehört zu einem der Dinge im
 * Regal, alle leuchten auf das richtige. Kniff: Der Schatten verzerrt sich, die Dinge tauschen die
 * Plätze, und wer abguckt, muss das Licht teilen.
 */
export const SCHATTENRATEN_INFO: MinigameInfo = {
  id: 'schattenraten',
  category: 'arcade',
  title: 'Schattenraten',
  tagline: 'Monster oder Teekanne? Auf dem Dachboden weiß man nie.',
  instructions: [
    'Welches Ding wirft den Schatten? Leucht mit dem Stick darauf.',
    'Je länger dein Licht dort bleibt, desto mehr Punkte sammelst du.',
    'Leuchtet ihr zu zweit auf dasselbe Ding, teilt ihr euch alles.',
  ],
  controls: { joystick: 'Leuchten', a: null, b: null },
  durationMs: 48_900,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
