import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schneefestung (MG-169, CHAOS-110): eine Person hält die Mauer, die anderen werfen Hüte herunter.
 * Kniff: Zum Flicken braucht sie Schnee, und den liefern nur die Treffer auf ihre Mauer.
 */
export const SCHNEEFESTUNG_INFO: MinigameInfo = {
  id: 'schneefestung',
  category: 'hybrid',
  title: 'Schneefestung',
  tagline: 'Jeder Treffer auf die Mauer bringt neuen Schnee.',
  instructions: [
    'Wirf mit A ein Loch und danach einem Schneemann den Hut weg.',
    'Hinter der Mauer fängst du Bälle, die durch Löcher fliegen.',
    'Halte dort A zum Flicken. Dabei fängst du aber nichts.',
  ],
  controls: { joystick: 'Laufen', a: 'Werfen, Flicken', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'last-vs-all', withThree: true, withTwo: true },
};
