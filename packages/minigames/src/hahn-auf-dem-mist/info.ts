import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Hahn auf dem Mist (MG-224, CHAOS-110): ein Hahn pustet Kletternde vom Misthaufen. Kniff: Pusten und
 * Festkrallen kosten beide Kraft, und ein kurzer Flügelschlag ist nur eine Finte.
 */
export const HAHN_AUF_DEM_MIST_INFO: MinigameInfo = {
  id: 'hahn-auf-dem-mist',
  category: 'physics',
  title: 'Hahn auf dem Mist',
  tagline: 'Sobald er die Flügel hebt, heißt es festkrallen.',
  instructions: [
    'Du kletterst von selbst. Halte A, um dich festzukrallen.',
    'Als Hahn hältst du A für Schwung und lässt los, um zu pusten.',
    'Tippt der Hahn nur kurz, war es eine Finte. Krallen macht müde.',
  ],
  controls: { joystick: null, a: 'Krallen, Pusten', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'board', withThree: true, withTwo: true },
};
