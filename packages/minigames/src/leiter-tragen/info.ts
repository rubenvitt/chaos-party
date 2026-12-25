import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Leiter tragen (MG-179, CHAOS-111): eine lange Leiter durch enge Gassen tragen. Kniff: Beide hängen
 * starr aneinander, und die Leiter der anderen versperrt den Weg.
 */
export const LEITER_TRAGEN_INFO: MinigameInfo = {
  id: 'leiter-tragen',
  category: 'physics',
  title: 'Leiter tragen',
  tagline: 'Vorsicht hinten! Nein, das andere Hinten!',
  instructions: [
    'Tragt eure Leiter zusammen unter eine kaputte Lampe.',
    'Bleibt dort kurz stehen, dann leuchtet sie wieder.',
    'In den Ecken hakt es. Lauft hintereinander durch die Gassen.',
  ],
  controls: { joystick: 'Tragen', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'random', withThree: true, withTwo: true },
};
