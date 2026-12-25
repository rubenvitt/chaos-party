import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Eimerkette (MG-180, CHAOS-111): Wasser vom Brunnen zum eigenen Baumhaus bringen. Kniff: Volle
 * Eimer machen langsam, geworfen sind sie schnell, und die anderen pieksen Löcher hinein.
 */
export const EIMERKETTE_INFO: MinigameInfo = {
  id: 'eimerkette',
  category: 'hybrid',
  title: 'Eimerkette',
  tagline: 'Es brennt! Na gut, es sind nur Kerzen.',
  instructions: [
    'Hol am Brunnen mit A Wasser und wirf den Eimer weiter.',
    'Gieß es mit A über die Kerzen auf eurem Baumhaus.',
    'Mit leeren Händen piekst A Löcher in fremde Eimer.',
  ],
  controls: { joystick: 'Laufen', a: 'Eimer, Pieksen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'last-vs-all', withThree: true, withTwo: true },
};
