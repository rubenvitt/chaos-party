import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pudding-Tauziehen (MG-171, CHAOS-111): im Takt am Seil ziehen, bis jemand im Pudding landet.
 * Kniff: Vor dem goldenen Schlag müssen sich beide einig werden, wer zieht und wer dagegenhält.
 */
export const PUDDING_TAUZIEHEN_INFO: MinigameInfo = {
  id: 'pudding-tauziehen',
  category: 'physics',
  title: 'Pudding-Tauziehen',
  tagline: 'Hau ruck! Wer loslässt, landet im Nachtisch.',
  instructions: [
    'Zieh mit A genau dann, wenn der Ring den Pudding berührt.',
    'Mit B stemmst du dich ein und hältst einen Zug auf.',
    'Beim goldenen Schlag zählt jeder Zug viel mehr.',
  ],
  controls: { joystick: null, a: 'Ziehen', b: 'Einstemmen' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'board', withThree: true, withTwo: true },
};
