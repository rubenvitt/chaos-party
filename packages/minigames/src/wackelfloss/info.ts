import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wackelfloß (MG-021, CHAOS-96): Ein Floß treibt durch Stromschnellen und neigt sich dorthin, wo
 * die meisten stehen. Baumstämme rammen es von der Seite. Kniff: A krallt sich fest – dann wirft
 * einen nichts um, aber man fängt auch keinen Fisch.
 */
export const WACKELFLOSS_INFO: MinigameInfo = {
  id: 'wackelfloss',
  category: 'physics',
  title: 'Wackelfloß',
  tagline: 'Festkrallen oder Fische fangen?',
  instructions: [
    'Das Floß kippt, wo alle stehen. Fische an Deck zählen 1.',
    'A halten = festkrallen. Wer einen Baumstamm aushält: 1.',
    'Reinlaufen schubst. Wer baden geht, verliert 2.',
  ],
  controls: { joystick: 'Laufen', a: 'Festkrallen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
