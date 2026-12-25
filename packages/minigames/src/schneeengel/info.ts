import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schneeengel (MG-123, CHAOS-106): Alle stapfen über ein verschneites Plateau und lassen sich in
 * den Schnee fallen. Kniff: Nur ein Engel in unberührtem Schnee zählt voll, und jeder Schritt,
 * auch der eigene, macht Schnee kaputt.
 */
export const SCHNEEENGEL_INFO: MinigameInfo = {
  id: 'schneeengel',
  category: 'arcade',
  title: 'Schneeengel',
  tagline: 'Leg deine Engel in unberührten Schnee!',
  instructions: [
    'Such dir ein Stück Schnee, durch das noch niemand gelaufen ist.',
    'Mit A lässt du dich nach vorn fallen und malst einen Engel.',
    'Je glatter der Schnee unter dir war, desto mehr zählt er.',
  ],
  controls: { joystick: 'Stapfen', a: 'Engel legen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'revier-malen',
  ipadZone: true,
};
