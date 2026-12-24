import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kühlschrank-Glück (MG-104, CHAOS-104): Mitternacht, alle stehen vor demselben Kühlschrank. Kniff
 * (aus dem M3-Kandidaten Geysir-Gier): Jede Leckerei wird unter allen geteilt, die sich noch trauen.
 * Beim zweiten Gurkengeräusch springt das Monster heraus.
 */
export const KUEHLSCHRANK_GLUECK_INFO: MinigameInfo = {
  id: 'kuehlschrank-glueck',
  category: 'hybrid',
  title: 'Kühlschrank-Glück',
  tagline: 'Nur noch ein Häppchen, das Gurkenmonster schläft bestimmt.',
  instructions: [
    'Mit A bleibst du und teilst den Happen mit allen, die bleiben.',
    'Mit B schleichst du ins Bett, satt und mit allen Resten.',
    'Einmal grummelt das Gurkenmonster nur, danach beißt es zu!',
  ],
  controls: { joystick: null, a: 'Naschen', b: 'Ins Bett' },
  durationMs: 54_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Happen',
  family: 'zocken',
  ipadZone: true,
};
