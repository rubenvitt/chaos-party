import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kissen-Fußball (MG-177, CHAOS-111): Fußball mit einem Riesenkissen. Kniff: Im eigenen Torraum
 * darf man es festhalten, aber es verliert Federn und fliegt dann immer weiter.
 */
export const KISSEN_FUSSBALL_INFO: MinigameInfo = {
  id: 'kissen-fussball',
  category: 'physics',
  title: 'Kissen-Fußball',
  tagline: 'Wer es zu fest knuddelt, sitzt in den Federn.',
  instructions: [
    'Schieß das Riesenkissen mit A in das Tor der anderen.',
    'Vor eurem Tor darfst du es mit A festhalten.',
    'Dabei verliert es Federn. Ist es leer, bekommen sie Punkte.',
  ],
  controls: { joystick: 'Laufen', a: 'Schießen, Halten', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'last-vs-all', withThree: true, withTwo: true },
};
