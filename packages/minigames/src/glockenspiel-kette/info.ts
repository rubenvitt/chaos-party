import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Glockenspiel-Kette (MG-038, CHAOS-97): Ein Lichtfunke hüpft über eine Reihe Glocken in den
 * Farben aller. Kniff: Alle halten dieselbe Kette am Leben. Sie bringt jedem mehr Punkte, reißt
 * aber für alle, wenn eine Person patzt.
 */
export const GLOCKENSPIEL_KETTE_INFO: MinigameInfo = {
  id: 'glockenspiel-kette',
  category: 'arcade',
  title: 'Glockenspiel-Kette',
  tagline: 'Eine Melodie, viele Hände. Wer reißt die Kette ab?',
  instructions: [
    'Ein Licht hüpft über die Glocken. Drück A, wenn es bei dir ist.',
    'Ihr haltet die Kette gemeinsam. Je länger, desto mehr für alle.',
    'Wer falsch läutet, verliert einen Punkt und die Kette reißt.',
  ],
  controls: { joystick: null, a: 'Läuten', b: null },
  durationMs: 42_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
