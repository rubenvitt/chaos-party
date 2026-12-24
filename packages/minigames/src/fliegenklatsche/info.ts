import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Fliegenklatsche (MG-046, CHAOS-98): Fliegen naschen am Kuchen und werden dabei fetter. Kniff: Wer
 * mit der Klatsche heranrast, verscheucht sie; anschleichen geht nur mit halbem Stick. Wespen
 * stechen, dann ist die Klatsche eine Weile lahm.
 */
export const FLIEGENKLATSCHE_INFO: MinigameInfo = {
  id: 'fliegenklatsche',
  category: 'arcade',
  title: 'Fliegenklatsche',
  tagline: 'Schleich dich an, sonst ist der Braten weg!',
  instructions: [
    'Beweg die Klatsche mit dem Stick und hau mit A zu.',
    'Fliegen merken, wenn du rast. Kipp den Stick nur ganz leicht!',
    'Fette Fliegen lohnen sich. Die gestreiften Wespen stechen aber!',
  ],
  controls: { joystick: 'Schleichen', a: 'Zuhauen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
