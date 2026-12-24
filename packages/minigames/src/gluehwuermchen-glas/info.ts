import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Glühwürmchen-Glas (MG-002, CHAOS-94): Glühwürmchen ins Glas sammeln und am eigenen Nest
 * abliefern. Kniff: Ein volles Glas zählt überproportional, leuchtet aber und lockt Motten, die
 * Würmchen klauen; A schließt kurz den Deckel.
 */
export const GLUEHWUERMCHEN_GLAS_INFO: MinigameInfo = {
  id: 'gluehwuermchen-glas',
  category: 'arcade',
  title: 'Glühwürmchen-Glas',
  tagline: 'Füll dein Glas mit Glühwürmchen und bring sie heim!',
  instructions: [
    'Sammle Glühwürmchen ein und trag sie zu deinem Nest.',
    'Ein volles Glas zählt viel mehr, lockt aber freche Motten an.',
    'Kommt eine angeflattert, mach mit A schnell den Deckel zu.',
  ],
  controls: { joystick: 'Laufen', a: 'Deckel zu', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
