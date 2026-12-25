import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Weichensteller (MG-187, CHAOS-112): Jeder Zug gehört an einen Bahnhof, und jede Person stellt die
 * Weiche davor. Kniff: Man darf auch fremde Züge zu sich lenken, und alle paar Sekunden rücken alle
 * einen Bahnhof weiter.
 */
export const WEICHENSTELLER_INFO: MinigameInfo = {
  id: 'weichensteller',
  category: 'hybrid',
  title: 'Weichensteller',
  tagline: 'Bitte zurückbleiben!',
  instructions: [
    'Stell mit A deine Weiche, wenn dein Zug kommt.',
    'Fremde Züge bringen dir wenig und fehlen den anderen.',
    'Lasst den goldenen Zug durch! Er hilft euch allen.',
  ],
  controls: { joystick: null, a: 'Weiche stellen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
