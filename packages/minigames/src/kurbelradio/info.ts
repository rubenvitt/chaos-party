import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kurbelradio (MG-052, CHAOS-99): Mit dem Stick im Kreis das alte Radio ankurbeln, so schnell, wie der Sender
 * es mag. Kniff: Wechselt der Sender, ändern sich Tempo und Richtung, dann heißt es rückwärts.
 */
export const KURBELRADIO_INFO: MinigameInfo = {
  id: 'kurbelradio',
  category: 'arcade',
  title: 'Kurbelradio',
  tagline: 'Walzer links herum, Polka rechts herum!',
  instructions: [
    'Stick im Kreis drehen, so herum und so schnell wie die Pfeile.',
    'Halte den Zeiger im grünen Feld, nur dann spielt Musik.',
    'Neuer Sender, neues Tempo! Wer ihn zuerst trifft: 4 extra.',
  ],
  controls: { joystick: 'Kurbeln', a: null, b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Takte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
