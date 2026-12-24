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
    'Sammle Fische an Deck. Das Floß kippt dahin, wo alle stehen.',
    'Rauscht ein Baumstamm an, krall dich kurz vorher mit A fest.',
    'Du darfst auch schubsen. Aber wer baden geht, verliert Punkte.',
  ],
  controls: { joystick: 'Laufen', a: 'Festkrallen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
