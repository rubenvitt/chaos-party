import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Angel-Auswurf (MG-067, CHAOS-100): die Angel genau vor einen Fisch auswerfen. Kniff: Große
 * Fische ziehen einen selbst ins Wasser, wenn man nicht gegenhält.
 */
export const ANGEL_AUSWURF_INFO: MinigameInfo = {
  id: 'angel-auswurf',
  category: 'hybrid',
  title: 'Angel-Auswurf',
  tagline: 'Wer hat hier wen an der Angel?',
  instructions: [
    'Halt A zum Ausholen und lass los. Länger halten wirft weiter.',
    'Beißt einer an, drück A und halt den Stick in Pfeilrichtung.',
    'Dicke Fische ziehen dich ins Wasser! Zuerst 20 Kilo gewinnt.',
  ],
  controls: { joystick: 'Gegenhalten', a: 'Werfen, Kurbeln', b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Kilo',
  family: 'zielen-werfen',
  ipadZone: true,
};
