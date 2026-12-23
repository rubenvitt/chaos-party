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
    'Sammle Glühwürmchen und bring sie zu deinem Nest.',
    'Je voller das Glas, desto mehr zählt es. Motten klauen daraus!',
    'A macht kurz den Deckel zu: Motten prallen ab.',
  ],
  controls: { joystick: 'Laufen', a: 'Deckel zu', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
