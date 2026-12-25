import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wendefliesen (MG-125, CHAOS-106): Alle hüpfen über Klappfliesen und drehen sie auf ihre Farbe.
 * Kniff: Drei eigene in einer Reihe rasten ein und gehören dir bis zum Ende der Runde.
 */
export const WENDEFLIESEN_INFO: MinigameInfo = {
  id: 'wendefliesen',
  category: 'arcade',
  title: 'Wendefliesen',
  tagline: 'Dreh dir drei Fliesen in eine Reihe!',
  instructions: [
    'Jede Fliese klappt um, wenn du auf ihr landest.',
    'Drei von dir in einer Reihe rasten ein und bleiben deine.',
    'Hüpf nicht auf eigene lose Fliesen, die klappen wieder weg!',
  ],
  controls: { joystick: 'Hüpfen', a: null, b: null },
  durationMs: 44_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'revier-malen',
  ipadZone: true,
};
