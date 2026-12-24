import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Maulwurf-Beet (MG-041, CHAOS-98): Jeder verteidigt fünf Löcher im eigenen Beet. Wer einen
 * Maulwurf nicht rechtzeitig haut, verliert ein Radieschen. Kniff: Der goldene flieht nach jedem
 * Treffer ins Nachbarbeet; wer ihn zum dritten Mal trifft, bekommt seine Beute.
 */
export const MAULWURF_BEET_INFO: MinigameInfo = {
  id: 'maulwurf-beet',
  category: 'arcade',
  title: 'Maulwurf-Beet',
  tagline: 'Finger weg von meinen Radieschen!',
  instructions: [
    'Stick wählt das Loch, loslassen heißt Mitte. A haut drauf.',
    'Zu langsam? Der Maulwurf klaut ein Radieschen. Helm: 2 Schläge.',
    'Gold flieht ins Nachbarbeet. Der dritte Treffer bringt Beute.',
  ],
  controls: { joystick: 'Loch wählen', a: 'Hauen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Radieschen',
  family: 'reflex-reaktion',
  ipadZone: true,
};
