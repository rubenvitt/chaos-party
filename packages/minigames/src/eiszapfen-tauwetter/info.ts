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
    'Weg von den Schatten: Dort schlägt gleich ein Zapfen ein.',
    'Zapfen bleiben stecken und versperren den Weg.',
    'Kristalle bringen 20 Punkte. Ohne Herzen bist du raus.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
