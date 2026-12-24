import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wasserbomben-Füllen (MG-059, CHAOS-99): Enten schwimmen im Planschbecken im Kreis. A halten füllt den Ballon,
 * loslassen wirft ihn. Kniff: Große Ballons treffen mehr und zählen mehr, platzen aber in der Hand.
 */
export const WASSERBOMBEN_INFO: MinigameInfo = {
  id: 'wasserbomben',
  category: 'arcade',
  title: 'Wasserbomben-Füllen',
  tagline: 'Noch ein Schluck Wasser passt bestimmt rein.',
  instructions: [
    'A halten: Ballon füllen. Loslassen: Wurf ins Becken vor dir.',
    'Größer trifft leichter und zählt mehr. Goldene Ente: doppelt.',
    'Zittert der Ballon, platzt er gleich. Dann bist du nass!',
  ],
  controls: { joystick: null, a: 'Füllen, Werfen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
