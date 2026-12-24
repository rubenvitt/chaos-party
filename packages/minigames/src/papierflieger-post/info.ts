import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Papierflieger-Post (MG-068, CHAOS-100): Papierflieger in Briefkästen auf einem fahrenden Zug
 * werfen. Kniff: Der Wind dreht und biegt jede Flugbahn.
 */
export const PAPIERFLIEGER_POST_INFO: MinigameInfo = {
  id: 'papierflieger-post',
  category: 'arcade',
  title: 'Papierflieger-Post',
  tagline: 'Luftpost, wörtlich genommen.',
  instructions: [
    'Dreh dich mit dem Stick und schick mit A einen Flieger los.',
    'Ziel ein Stück vor den Briefkasten, denn der Zug fährt weiter.',
    'Schau auf den Windsack! Der Wind trägt deine Flieger mit.',
  ],
  controls: { joystick: 'Drehen', a: 'Losschicken', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zielen-werfen',
  ipadZone: true,
};
