import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Dosen-Roboter (MG-061, CHAOS-100): Wurfbude, in der die Dosen kleine Roboter sind. Kniff: Wer
 * zu lange auf einen zielt, den bemerkt er und huscht davon, gern ins Zielkreuz der anderen.
 */
export const DOSEN_ROBOTER_INFO: MinigameInfo = {
  id: 'dosen-roboter',
  category: 'arcade',
  title: 'Dosen-Roboter',
  tagline: 'Diese Dosen haben Beine.',
  instructions: [
    'Ziel mit dem Stick auf eine Dose und wirf mit A.',
    'Starr sie nicht an, sonst kriegt sie Angst und rennt weg!',
    'Die Flitzer ganz oben lohnen sich. Zuerst 25 Punkte gewinnt.',
  ],
  controls: { joystick: 'Zielen', a: 'Werfen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zielen-werfen',
  ipadZone: true,
};
