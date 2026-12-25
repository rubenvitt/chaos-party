import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Domino-Linien (MG-128, CHAOS-106): Alle laufen über einen langen Tisch und ziehen eine Spur aus
 * Dominosteinen hinter sich her. Kniff: Am Ende kippen alle ersten Steine zugleich, und ein Stein
 * zählt für die Welle, die ihn zuerst umwirft, egal, wer ihn gelegt hat.
 */
export const DOMINO_LINIEN_INFO: MinigameInfo = {
  id: 'domino-linien',
  category: 'arcade',
  title: 'Domino-Linien',
  tagline: 'Leg die Reihe, die am meisten Steine umwirft!',
  instructions: [
    'Halt A und lauf los, dann stellst du Steine hinter dir auf.',
    'Lass keine Lücke und nimm die goldenen Steine unterwegs mit.',
    'Alles, was deine Welle umwirft, zählt für dich. Auch Fremdes!',
  ],
  controls: { joystick: 'Laufen', a: 'Steine legen', b: null },
  durationMs: 44_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'revier-malen',
  ipadZone: true,
};
