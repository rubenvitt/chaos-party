import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Rolltreppen-Chaos (MG-083, CHAOS-102): nach oben durchs Puppen-Kaufhaus. Kniff: Die Rolltreppen
 * drehen ständig um. Wer das Blinken übersieht, fährt wieder hinunter.
 */
export const ROLLTREPPEN_CHAOS_INFO: MinigameInfo = {
  id: 'rolltreppen-chaos',
  category: 'arcade',
  title: 'Rolltreppen-Chaos',
  tagline: 'Dritter Stock, Socken. Oder doch wieder Keller?',
  instructions: [
    'Lauf zu einer Rolltreppe, die hochfährt, und drück nach oben.',
    'Blinkt sie, dreht sie gleich um und nimmt dich mit runter.',
    'Oben rutschst du zurück. Wer 16 Stockwerke schafft, gewinnt.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Stockwerke',
  family: 'rennen-parcours',
  ipadZone: true,
};
