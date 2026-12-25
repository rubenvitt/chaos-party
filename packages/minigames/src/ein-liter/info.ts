import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Ein Liter (MG-149, CHAOS-108): Jeder füllt dasselbe Gefäß mit genau einem Liter. Kniff: Die
 * Skala reicht nur bis zur Hälfte, die Gefäße sind krumm und schief, und der Hahn tropft nach.
 */
export const EIN_LITER_INFO: MinigameInfo = {
  id: 'ein-liter',
  category: 'hybrid',
  title: 'Ein Liter',
  tagline: 'Ach, das sieht doch ungefähr richtig aus.',
  instructions: [
    'Halt A, um das Gefäß zu füllen. Du willst genau einen Liter.',
    'Die Skala endet beim halben Liter, den Rest musst du schätzen.',
    'Achte auf die Form. Und wenn du loslässt, tropft es noch nach.',
  ],
  controls: { joystick: null, a: 'Füllen', b: null },
  durationMs: 57_250,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
