import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Karottenstaffel (MG-178, CHAOS-111): Staffellauf mit Karotte als Stab. Kniff: Ein Hase knabbert
 * sie kürzer, und wer am anderen Ende wartet, lockt ihn zum anderen Team.
 */
export const KAROTTENSTAFFEL_INFO: MinigameInfo = {
  id: 'karottenstaffel',
  category: 'arcade',
  title: 'Karottenstaffel',
  tagline: 'Hinter dir hoppelt jemand mit großem Appetit.',
  instructions: [
    'Trag die Karotte zur anderen Person, dann läuft sie weiter.',
    'Spring mit A über die Hürden und über den schnappenden Hasen.',
    'Wartest du gerade, lockt A den Hasen zu den anderen.',
  ],
  controls: { joystick: 'Laufen', a: 'Hüpfen, Locken', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'board', withThree: true, withTwo: true },
};
