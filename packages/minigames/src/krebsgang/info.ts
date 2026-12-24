import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Krebsgang (MG-089, CHAOS-102): Strandlauf hin und her, aber seitwärts. Kniff: Der Krebs schaut
 * dorthin, wohin man lenkt, und läuft quer dazu. Wellen spülen jeden mit, der sich nicht eingräbt.
 */
export const KREBSGANG_INFO: MinigameInfo = {
  id: 'krebsgang',
  category: 'arcade',
  title: 'Krebsgang',
  tagline: 'Der kürzeste Weg führt immer seitwärts.',
  instructions: [
    'Stick hoch, und dein Krebs flitzt seitwärts nach rechts.',
    'Lauf zwischen den Sandburgen hin und her, um die Steine rum.',
    'Kommt eine Welle, lass den Stick los und grab dich ein.',
  ],
  controls: { joystick: 'Seitwärts', a: null, b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'rennen-parcours',
  ipadZone: true,
};
