import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Busch-Versteck (MG-170, CHAOS-110): eine Person sucht, die anderen stecken in Büschen. Kniff: Auch
 * echte Büsche hüpfen und naschen. Verraten wird man nur durch sein Verhalten.
 */
export const BUSCH_VERSTECK_INFO: MinigameInfo = {
  id: 'busch-versteck',
  category: 'hybrid',
  title: 'Busch-Versteck',
  tagline: 'Welcher Busch hat hier Hunger?',
  instructions: [
    'Beweg den Stick, dann merkst du, welcher Busch du bist.',
    'Hüpf über Beeren und lass mit A einen anderen Busch rascheln.',
    'Wer sucht, stupst mit A. Im falschen Busch sitzt ein Igel.',
  ],
  controls: { joystick: 'Hüpfen, Laufen', a: 'Stupsen, Locken', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'random', withThree: true, withTwo: true },
};
