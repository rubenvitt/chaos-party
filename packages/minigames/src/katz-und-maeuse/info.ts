import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Katz und Mäuse (MG-161, CHAOS-110): eine Katze gegen die Mäuse in der Küche. Kniff: Käse macht
 * langsam und zählt erst im Mauseloch; wer im Wollknäuel hängt, wird von Freunden befreit.
 */
export const KATZ_UND_MAEUSE_INFO: MinigameInfo = {
  id: 'katz-und-maeuse',
  category: 'arcade',
  title: 'Katz und Mäuse',
  tagline: 'Eine Katze, viel Käse und lauter freche Mäuse.',
  instructions: [
    'Als Katze springst du mit A auf die Mäuse und wickelst sie ein.',
    'Als Maus schleppst du Käse ins Loch. Viel Käse macht dich lahm.',
    'Steckt ein Freund im Wollknäuel, lauf hin und befrei ihn.',
  ],
  controls: { joystick: 'Laufen', a: 'Springen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'board', withThree: true, withTwo: true },
};
