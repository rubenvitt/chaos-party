import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Vogel-Melodie (MG-094, CHAOS-103): Der Vogel singt Richtungen, alle singen sie mit dem Stick nach.
 * Kniff: Ein Kuckuck ruft falsche Töne dazwischen, und wer am schlechtesten singt, verliert Federn
 * an die Katze.
 */
export const VOGEL_MELODIE_INFO: MinigameInfo = {
  id: 'vogel-melodie',
  category: 'arcade',
  title: 'Vogel-Melodie',
  tagline: 'Ein Kuckuck, eine Katze und viel zu hohe Töne.',
  instructions: [
    'Sing dem Vogel nach und tipp den Stick dafür in jede Richtung.',
    'Ruft der rote Kuckuck dazwischen, dann überhör ihn einfach.',
    'Singst du am schlechtesten, rupft dir die Katze ein paar Federn.',
  ],
  controls: { joystick: 'Nachsingen', a: null, b: null },
  durationMs: 52_900,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Töne',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
