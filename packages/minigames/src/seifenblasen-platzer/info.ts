import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Seifenblasen-Platzer (MG-007, CHAOS-94): mit dem Zahnstocher Seifenblasen der eigenen Farbe
 * zerplatzen. Kniff: Eine fremde Blase schließt einen kurz selbst in einer Seifenblase ein.
 */
export const SEIFENBLASEN_PLATZER_INFO: MinigameInfo = {
  id: 'seifenblasen-platzer',
  category: 'arcade',
  title: 'Seifenblasen-Platzer',
  tagline: 'Pieks deine Blasen, aber nur deine!',
  instructions: [
    'Ziel mit dem Stick und pieks mit A die Blasen in deiner Farbe.',
    'Kleine Blasen zählen mehr. Goldene dürfen alle zerplatzen.',
    'Piekst du eine fremde, steckst du kurz selbst in einer Blase.',
  ],
  controls: { joystick: 'Zielen', a: 'Pieksen', b: null },
  durationMs: 30_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
