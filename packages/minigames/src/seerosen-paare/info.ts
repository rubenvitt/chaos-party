import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Seerosen-Paare (MG-096, CHAOS-103): Alle hüpfen gleichzeitig über denselben Teich und decken
 * Seerosen auf. Kniff: Eine offene Rose darf dir jeder wegschnappen, und ein Frosch vertauscht
 * immer wieder zwei davon.
 */
export const SEEROSEN_PAARE_INFO: MinigameInfo = {
  id: 'seerosen-paare',
  category: 'hybrid',
  title: 'Seerosen-Paare',
  tagline: 'Memory für alle, die nicht still sitzen können.',
  instructions: [
    'Hüpf mit dem Stick umher. Bleibst du stehen, geht die Rose auf.',
    'Findest du die passende Rose dazu, gehört das Paar dir.',
    'Auch offene Rosen der anderen zählen, also schnapp sie dir!',
  ],
  controls: { joystick: 'Hüpfen', a: null, b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Paare',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
