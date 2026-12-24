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
  tagline: 'Schleich dich an – sonst ist der Braten weg!',
  instructions: [
    'Stick bewegt die Klatsche, A haut zu. Fette Fliegen zählen mehr.',
    'Schnelle Klatschen verscheuchen sie: Stick nur leicht kippen!',
    'Wespen sind gelb gestreift. Ein Stich macht dich langsam.',
  ],
  controls: { joystick: 'Schleichen', a: 'Zuhauen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
