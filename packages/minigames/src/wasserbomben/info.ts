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
    'Halt A, um den Ballon zu füllen, und lass los, um zu werfen.',
    'Große Ballons treffen leichter. Goldene Enten zählen doppelt!',
    'Zittert der Ballon, wirf ihn schnell. Sonst bist du selbst nass!',
  ],
  controls: { joystick: null, a: 'Füllen, Werfen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
