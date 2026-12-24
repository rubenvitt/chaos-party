import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Melonen-Rodeo (MG-027, CHAOS-96): Auf rollenden Melonen reiten und andere rammen. Nach drei
 * Treffern platzt die Melone. Kniff: Zu Fuß ist man langsamer, aber nicht umzuwerfen – und kann
 * selbst Melonen eintreten.
 */
export const MELONEN_RODEO_INFO: MinigameInfo = {
  id: 'melonen-rodeo',
  category: 'physics',
  title: 'Melonen-Rodeo',
  tagline: 'Oben bleiben, bis die anderen platzen.',
  instructions: [
    'Jede Sekunde auf deiner Melone zählt 1. A = Schub!',
    'Rammen macht Risse: 1 Punkt. Drei Risse, Platzer: 3.',
    'Zu Fuß: A tritt Melonen ein oder steigt auf eine neue.',
  ],
  controls: { joystick: 'Rollen', a: 'Schub/Treten', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
