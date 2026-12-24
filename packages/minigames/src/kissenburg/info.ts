import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kissenburg (MG-022, CHAOS-96): Kissenschlacht in kurzen Runden auf einem Riesenbett. A halten
 * lädt den Wurf auf, loslassen wirft. Kniff: Jeder Treffer platzt in eine Federwolke, die kurz die
 * Sicht verdeckt. Wer als Letzter im Bett ist, gewinnt die Runde.
 */
export const KISSENBURG_INFO: MinigameInfo = {
  id: 'kissenburg',
  category: 'physics',
  title: 'Kissenburg',
  tagline: 'Wer bleibt am längsten im Bett?',
  instructions: [
    'Halt A, um auszuholen, und lass los, um dein Kissen zu werfen.',
    'Je länger du ausholst, desto härter fliegt es. Überall Federn!',
    'Schubs die anderen aus dem Bett. Wer übrig bleibt, räumt ab.',
  ],
  controls: { joystick: 'Laufen', a: 'Ausholen/Wurf', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
