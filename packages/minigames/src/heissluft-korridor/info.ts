import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Heißluft-Korridor (MG-058, CHAOS-99): A zündet den Brenner, der Ballon steigt träge und sinkt träge. Kniff: Der
 * Korridor wandert, Böen drücken alle hoch oder runter, und Vögel fliegen mitten hindurch.
 */
export const HEISSLUFT_KORRIDOR_INFO: MinigameInfo = {
  id: 'heissluft-korridor',
  category: 'arcade',
  title: 'Heißluft-Korridor',
  tagline: 'Hoch, runter, Vogel! Bitte im Korridor bleiben.',
  instructions: [
    'Halt A, dann steigt dein Ballon. Lass los und er sinkt langsam.',
    'Bleib im hellen Band. Genau in der Mitte zählt es doppelt!',
    'Pfeile warnen dich vor Böen. Und flieg bloß keinen Vogel an!',
  ],
  controls: { joystick: null, a: 'Brenner', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
