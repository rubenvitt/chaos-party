import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wackelsteg (MG-212, CHAOS-104): Jeder stapelt Kürbisse auf den eigenen Steg, und der federt nach.
 * Kniff: Bricht ein Steg, wackeln die Nachbarn mit; die Ente setzt sich auf den vollsten.
 */
export const WACKELSTEG_INFO: MinigameInfo = {
  id: 'wackelsteg',
  category: 'physics',
  title: 'Wackelsteg',
  tagline: 'Einer geht noch, sagte der Steg und machte knacks.',
  instructions: [
    'Mit A rollst du einen Kürbis auf deinen Steg.',
    'Drückst du kurz nicht, wird geerntet. Viele zählen mehr.',
    'Der Steg wippt nach jedem Kürbis. Bricht er, ist alles weg.',
  ],
  controls: { joystick: null, a: 'Kürbis', b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zocken',
  ipadZone: true,
};
