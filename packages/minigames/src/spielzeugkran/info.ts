import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Spielzeugkran (MG-080, CHAOS-101): mit einem Kran Kisten stapeln. Kniff: Alle bauen am selben Turm. Wer ihn umwirft, verliert
 * alle eigenen Kisten darin, die anderen behalten ihre.
 */
export const SPIELZEUGKRAN_INFO: MinigameInfo = {
  id: 'spielzeugkran',
  category: 'hybrid',
  title: 'Spielzeugkran',
  tagline: 'Ein Turm für alle. Schuld ist immer der Letzte.',
  instructions: [
    'Fahr deinen Kran mit dem Stick und lass mit A die Kiste los.',
    'Je höher deine Kiste liegt, desto mehr zählt sie.',
    'Kippt der Turm durch dich, sind deine Kisten darin futsch.',
  ],
  controls: { joystick: 'Kran fahren', a: 'Loslassen', b: null },
  durationMs: 55_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'balance-stapeln',
  ipadZone: true,
};
