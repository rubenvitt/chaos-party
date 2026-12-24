import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kirschkern-Spucken (MG-069, CHAOS-100): Weitspucken mit sechs Kernen. Kniff: Spatzen schnappen
 * Kerne aus der Luft, und der Wind macht mal flache, mal steile Würfe besser.
 */
export const KIRSCHKERN_SPUCKEN_INFO: MinigameInfo = {
  id: 'kirschkern-spucken',
  category: 'arcade',
  title: 'Kirschkern-Spucken',
  tagline: 'Backen voll und los.',
  instructions: [
    'Halt A für dicke Backen und lass los, bevor sie platzen!',
    'Dann pendelt ein Pfeil. Spuck mit A, wenn er gut steht.',
    'Pass auf die Spatzen auf, die schnappen dir Kerne weg.',
  ],
  controls: { joystick: null, a: 'Backen, Winkel', b: null },
  durationMs: 48_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Meter',
  family: 'zielen-werfen',
  ipadZone: true,
};
