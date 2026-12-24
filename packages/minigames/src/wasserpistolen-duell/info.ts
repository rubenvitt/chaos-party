import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wasserpistolen-Duell (MG-042, CHAOS-98): A halten baut Druck auf, bei „LOS“ loslassen. Kniff:
 * Auf der Tafel stehen auch „LASSO“, „SOLO“ und „SOS“, und zu früh gepumpter Druck entweicht. Es
 * gewinnt der volle Tank, nicht der schnellste Finger.
 */
export const WASSERPISTOLEN_DUELL_INFO: MinigameInfo = {
  id: 'wasserpistolen-duell',
  category: 'arcade',
  title: 'Wasserpistolen-Duell',
  tagline: 'Pumpen, Nerven behalten, abdrücken!',
  instructions: [
    'Halt A zum Pumpen. Lass los, sobald „LOS“ auf der Tafel steht.',
    'Ein voller Tank zählt am meisten. Zu früh gepumpt, leckt er.',
    'Lies genau! Bei LASSO, SOLO oder SOS wirst du selbst nass.',
  ],
  controls: { joystick: null, a: 'Pumpen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Liter',
  family: 'reflex-reaktion',
  ipadZone: true,
};
