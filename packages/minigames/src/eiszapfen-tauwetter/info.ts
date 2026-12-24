import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Eiszapfen-Tauwetter (MG-019, CHAOS-95): In der Eishöhle taut es, Zapfen fallen von der Decke.
 * Kniff: Sie bleiben im Boden stecken und versperren den Weg, die Höhle wird zum Irrgarten.
 */
export const EISZAPFEN_TAUWETTER_INFO: MinigameInfo = {
  id: 'eiszapfen-tauwetter',
  category: 'arcade',
  title: 'Eiszapfen-Tauwetter',
  tagline: 'Die Höhle wird immer enger!',
  instructions: [
    'Siehst du einen Schatten, lauf weg. Da kracht gleich ein Zapfen!',
    'Die Zapfen bleiben stecken und versperren dir den Weg.',
    'Sammle Kristalle. Aber ohne Herzen ist die Höhle für dich zu.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
