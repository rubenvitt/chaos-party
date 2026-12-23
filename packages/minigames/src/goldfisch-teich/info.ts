import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Goldfisch-Teich (MG-009, CHAOS-94): mit dem Kescher geduckt am Steg warten und im richtigen
 * Moment zuschnappen. Kniff: Fische kommen nur zu ruhigen Stegen, und wer aufspringt,
 * verscheucht sie zu den Nachbarn.
 */
export const GOLDFISCH_TEICH_INFO: MinigameInfo = {
  id: 'goldfisch-teich',
  category: 'arcade',
  title: 'Goldfisch-Teich',
  tagline: 'Pssst! Duck dich, dann kommen die Fische.',
  instructions: [
    'A halten: ducken. Nur zu ruhigen Stegen kommen Fische.',
    'A loslassen: zuschnappen! Bis 4 zählt jeder Fisch mehr.',
    'Bei 5 reißt das Netz. Goldfische zählen wie zwei.',
  ],
  controls: { joystick: null, a: 'Ducken & fangen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
