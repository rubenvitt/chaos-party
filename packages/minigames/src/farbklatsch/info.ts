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
    'Ist der Klecks in deiner Farbe, drück A. Sonst drück B.',
    'Das Zeichen darauf will dich nur reinlegen. Schau auf die Farbe!',
    'Kurz vor Schluss dreht es sich um, dann zählt nur das Zeichen.',
  ],
  controls: { joystick: null, a: 'Meins!', b: 'Nicht meins' },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
