import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Riesenhuhn (MG-167, CHAOS-110): ein großes Huhn gegen Küken. Kniff: Es scharrt die Körner selbst
 * frei, also müssen die Küken dorthin, wo es seine Eierbomben legt.
 */
export const RIESENHUHN_INFO: MinigameInfo = {
  id: 'riesenhuhn',
  category: 'arcade',
  title: 'Riesenhuhn',
  tagline: 'Wo das Huhn scharrt, liegen Körner und Bomben.',
  instructions: [
    'Als Huhn legst du mit A Eier, die gleich darauf platzen.',
    'Als Küken läufst du hinterher und pickst die Körner auf.',
    'Geht ein Ei daneben, gibt es Futter. Viele Eier bremsen dich.',
  ],
  controls: { joystick: 'Laufen', a: 'Ei, Flattern', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'board', withThree: true, withTwo: true },
};
