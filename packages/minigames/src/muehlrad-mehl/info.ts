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
    'Tipp A, um Mehl zu mahlen. Halt A, um den Sack zuzubinden.',
    'Fast volle Säcke bringen extra, überfüllte platzen dir aber.',
    'Läuft das Rad schnell, kommt viel. Wer 700 Kilo schafft, siegt!',
  ],
  controls: { joystick: null, a: 'Mahlen, Binden', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Kilo',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
