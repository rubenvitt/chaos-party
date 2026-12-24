import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pendel-Parade (MG-013, CHAOS-95): Über einen schmalen Steg pendeln, an fünf schweren Pendeln
 * vorbei. Kniff: Ein Pendel bleibt plötzlich oben hängen und schwingt in einem anderen Takt weiter.
 */
export const PENDEL_PARADE_INFO: MinigameInfo = {
  id: 'pendel-parade',
  category: 'arcade',
  title: 'Pendel-Parade',
  tagline: 'Hin und her über den Steg!',
  instructions: [
    'Lauf immer wieder von einem Ufer zum anderen.',
    'Jedes Pendel, an dem du vorbeikommst, zählt. Ufer zählen mehr.',
    'Blinkt ein Pendel, schwingt es gleich in einem anderen Takt.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
