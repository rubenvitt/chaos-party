import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Taktstock-Kanon (MG-168, CHAOS-110): eine Person dirigiert, das Orchester spielt nach. Kniff: Es
 * spielt immer den vorigen Schlag, später den vorvorigen, und der Dirigent täuscht an.
 */
export const TAKTSTOCK_INFO: MinigameInfo = {
  id: 'taktstock',
  category: 'arcade',
  title: 'Taktstock-Kanon',
  tagline: 'Einer dirigiert, alle anderen hinken hinterher.',
  instructions: [
    'Als Dirigent zeigst du auf jeden Schlag eine Richtung.',
    'Im Orchester machst du nach, was er einen Schlag vorher zeigte.',
    'Später sind es zwei Schläge. Und der Dirigent täuscht gern an.',
  ],
  controls: { joystick: 'Richtung zeigen', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'random', withThree: true, withTwo: true },
};
