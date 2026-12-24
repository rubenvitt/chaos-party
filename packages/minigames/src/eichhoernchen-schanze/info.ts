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
    'Drück A, sobald dein Eichhörnchen am Fähnchen vorbeisaust.',
    'Schau vorher auf den Wind, er schiebt das Fähnchen hin und her.',
    'Drückst du genau beim Landen noch mal A, gibt es Extrameter.',
  ],
  controls: { joystick: null, a: 'Springen', b: null },
  durationMs: 36_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'timing-rhythmus',
  ipadZone: true,
};
