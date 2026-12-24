import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Farbklatsch (MG-044, CHAOS-98): Auf der Leinwand erscheint ein Farbklecks mit einem Zeichen. Ist
 * es die eigene Farbe, A, sonst B. Kniff: Das Zeichen gehört oft jemand anderem, und zum Schluss
 * dreht sich die Regel um: Dann zählt das Zeichen und nicht mehr die Farbe.
 */
export const FARBKLATSCH_INFO: MinigameInfo = {
  id: 'farbklatsch',
  category: 'arcade',
  title: 'Farbklatsch',
  tagline: 'Meins oder nicht meins? Trau nicht dem Zeichen!',
  instructions: [
    'Deine Farbe: A (3 Punkte). Fremde Farbe: B (1 Punkt).',
    'Nur die Farbe zählt! Das Zeichen darauf will dich verwirren.',
    'Zum Schluss dreht es sich um: Dann zählt nur das Zeichen.',
  ],
  controls: { joystick: null, a: 'Meins!', b: 'Nicht meins' },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
