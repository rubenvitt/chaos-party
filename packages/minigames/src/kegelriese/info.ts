import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kegelriese (MG-164, CHAOS-110): eine Person kegelt, die anderen sind die Kegel. Kniff: Die Kugel
 * lässt sich im Rollen lenken, und wer umfällt, reißt mit, wer hinter ihm steht.
 */
export const KEGELRIESE_INFO: MinigameInfo = {
  id: 'kegelriese',
  category: 'physics',
  title: 'Kegelriese',
  tagline: 'Einer kegelt, und die Kegel laufen weg.',
  instructions: [
    'Als Riese hältst du A für Schwung und lenkst die rollende Kugel.',
    'Als Kegel sammelst du Kronen und hüpfst mit A über die Kugel.',
    'Bleibt nicht im Pulk, denn wer umfällt, reißt andere mit.',
  ],
  controls: { joystick: 'Laufen, Lenken', a: 'Rollen, Hüpfen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'last-vs-all', withThree: true, withTwo: true },
};
