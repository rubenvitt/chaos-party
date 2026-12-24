import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kaktus-Darts (MG-065, CHAOS-100): Stacheln auf eine drehende Scheibe werfen. Kniff: Steckende
 * Stacheln sperren ihr Feld für alle, gewertet wird die Mehrheit je Farbe, und Stacheln sind knapp.
 */
export const KAKTUS_DARTS_INFO: MinigameInfo = {
  id: 'kaktus-darts',
  category: 'arcade',
  title: 'Kaktus-Darts',
  tagline: 'Bitte nicht umarmen.',
  instructions: [
    'Mit A wirfst du auf das Feld, das gerade vor dir ist.',
    'Schnapp dir zwei Felder einer Farbe, dann gehört sie dir.',
    'Triffst du ein besetztes Feld, pikst der Stachel dich selbst!',
  ],
  controls: { joystick: null, a: 'Stachel werfen', b: null },
  durationMs: 43_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zielen-werfen',
  ipadZone: true,
};
