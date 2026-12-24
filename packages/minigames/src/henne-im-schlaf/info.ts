import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Henne im Schlaf (MG-106, CHAOS-104): In der Mitte schläft die Henne auf ihren Eiern. Jeder Schritt
 * macht Lärm, und der Lärm aller zählt zusammen. Kniff: Wer rennt, weckt die Henne auch für die
 * anderen; wer beim Aufwachen stillsteht, wird übersehen.
 */
export const HENNE_IM_SCHLAF_INFO: MinigameInfo = {
  id: 'henne-im-schlaf',
  category: 'arcade',
  title: 'Henne im Schlaf',
  tagline: 'Psst! Auf Zehenspitzen schmeckt das Frühstücksei am besten.',
  instructions: [
    'Schleich mit dem Stick zur Henne und nimm mit A ein Ei.',
    'Bring die Eier in dein Nest. Mehr auf einmal zählt mehr.',
    'Macht die Henne die Augen auf, bleib sofort stehen!',
  ],
  controls: { joystick: 'Schleichen', a: 'Ei nehmen', b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Eier',
  family: 'zocken',
  ipadZone: true,
};
