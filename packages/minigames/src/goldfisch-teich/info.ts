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
    'Halt A und bleib geduckt, dann trauen sich die Fische zu dir.',
    'Lass los, wenn viele da sind. Zusammen zählen sie viel mehr!',
    'Aber bei fünf reißt dein Netz, und Goldfische zählen wie zwei.',
  ],
  controls: { joystick: null, a: 'Ducken & fangen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
