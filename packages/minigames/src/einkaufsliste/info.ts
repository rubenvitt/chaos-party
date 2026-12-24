import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Einkaufsliste (MG-093, CHAOS-103): Der eigene Zettel ist nur kurz zu sehen, dann heißt es laufen,
 * einsammeln, bezahlen. Kniff: Mit B landet das letzte Teil im Korb der Nachbarin, auch wenn sie es
 * gar nicht braucht.
 */
export const EINKAUFSLISTE_INFO: MinigameInfo = {
  id: 'einkaufsliste',
  category: 'arcade',
  title: 'Einkaufsliste',
  tagline: 'Milch, Eier, und was war noch mal das Dritte?',
  instructions: [
    'Merk dir deinen Zettel und hol mit A alles aus den Kisten.',
    'Bezahl in der Mitte mit A, ein fehlerfreier Korb gibt Bonus.',
    'Mit B schmuggelst du anderen dein letztes Teil in den Korb.',
  ],
  controls: { joystick: 'Laufen', a: 'Nehmen', b: 'Schmuggeln' },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
