import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schneeball-Fort (MG-062, CHAOS-100): vier Schneeforts bewerfen einander. Kniff: Je länger man
 * formt, desto größer und langsamer wird der Ball, und solange steht man still.
 */
export const SCHNEEBALL_FORT_INFO: MinigameInfo = {
  id: 'schneeball-fort',
  category: 'hybrid',
  title: 'Schneeball-Fort',
  tagline: 'Groß ist schön, klein ist schnell.',
  instructions: [
    'Halt B und form einen Schneeball, dann wirf ihn mit A.',
    'Beim Formen stehst du still. Der Stick dreht dann nur den Pfeil.',
    'Dicke Bälle brechen durch die Mauer, kleine prallen ab.',
  ],
  controls: { joystick: 'Laufen, Zielen', a: 'Werfen', b: 'Ball formen' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zielen-werfen',
  ipadZone: true,
};
