import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Eichhörnchen-Schanze (MG-040, CHAOS-97): Vier Schanzen nebeneinander, alle fahren zugleich an.
 * Kniff: Zwei Zeitpunkte je Sprung (Absprung und Landung), und der Wind verschiebt den besten
 * Absprung bis kurz vor dem Schanzentisch.
 */
export const EICHHOERNCHEN_SCHANZE_INFO: MinigameInfo = {
  id: 'eichhoernchen-schanze',
  category: 'arcade',
  title: 'Eichhörnchen-Schanze',
  tagline: 'Absprung, Flug, Landung. Haltung bitte!',
  instructions: [
    'A springt ab, sobald dein Eichhörnchen am Fähnchen ist.',
    'Der Wind schiebt das Fähnchen. Mehr Rückenwind, mehr Meter!',
    'Zweites A genau bei der Landung gibt Haltungsmeter dazu.',
  ],
  controls: { joystick: null, a: 'Springen', b: null },
  durationMs: 36_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'timing-rhythmus',
  ipadZone: true,
};
