import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Gartenzaun (MG-124, CHAOS-106): Alle stecken Pfosten und zäunen Beete ein. Kniff: Erst der
 * geschlossene Zaun bringt etwas. Ein großer bringt viel, steht aber lange offen, und die Ziege
 * frisst offene Zäune.
 */
export const GARTENZAUN_INFO: MinigameInfo = {
  id: 'gartenzaun',
  category: 'arcade',
  title: 'Gartenzaun',
  tagline: 'Zäun dir das größte Stück Garten ein!',
  instructions: [
    'Mit A steckst du einen Pfosten. Sechs Stück hast du dabei.',
    'Zurück am ersten Pfosten? Drück A, und der Garten gehört dir.',
    'Die Ziege frisst offene Zäune. Lauf hin, dann haut sie ab!',
  ],
  controls: { joystick: 'Laufen', a: 'Pfosten', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Felder',
  family: 'revier-malen',
  ipadZone: true,
};
