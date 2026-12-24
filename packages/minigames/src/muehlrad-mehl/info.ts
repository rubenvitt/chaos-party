import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Mühlrad-Mehl (MG-053, CHAOS-99): Kurz drücken mahlt Mehl in den Sack, lang drücken bindet ihn zu. Kniff: Volle
 * Säcke rieseln und platzen, und je schneller das Mühlrad läuft, desto mehr fällt auf einmal.
 */
export const MUEHLRAD_MEHL_INFO: MinigameInfo = {
  id: 'muehlrad-mehl',
  category: 'arcade',
  title: 'Mühlrad-Mehl',
  tagline: 'Noch eine Schippe? Oder lieber zubinden?',
  instructions: [
    'A kurz: Mehl mahlen. A lang halten: Sack zubinden, das zählt.',
    'Dreht das Rad schnell, kommt viel. Über 100 platzt der Sack!',
    'Ab 90 gibt es 25 extra. Zuerst 700 Kilo gewinnt.',
  ],
  controls: { joystick: null, a: 'Mahlen, Binden', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Kilo',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
