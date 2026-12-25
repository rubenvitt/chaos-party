import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Hängebrücke (MG-226, CHAOS-112): Alle stehen auf einer schwingenden Brücke, während Melonenkarren
 * hinüberrollen. Kniff: Je wilder sie schwingt, desto mehr Punkte bringt das Gegenlehnen, aber die
 * Melonen brauchen Ruhe.
 */
export const HAENGEBRUECKE_INFO: MinigameInfo = {
  id: 'haengebruecke',
  category: 'hybrid',
  title: 'Hängebrücke',
  tagline: 'Wer hat die Melonen hier langgeschickt?',
  instructions: [
    'Schwingt die Brücke nach rechts, lehn dich mit A nach links.',
    'Schwingt sie nach links, lehn dich mit B nach rechts.',
    'Beruhigt sie zusammen, sonst fallen die Melonen vom Karren!',
  ],
  controls: { joystick: null, a: 'Links lehnen', b: 'Rechts lehnen' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
