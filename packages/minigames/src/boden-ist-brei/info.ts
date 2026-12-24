import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Der Boden ist Brei (MG-016, CHAOS-95): Heißer Grießbrei flutet die Küche, nur Kissen sind
 * trocken. Kniff: Jedes Kissen trägt nur eine bestimmte Zahl Figuren und sinkt sonst ein.
 */
export const BODEN_IST_BREI_INFO: MinigameInfo = {
  id: 'boden-ist-brei',
  category: 'arcade',
  title: 'Der Boden ist Brei',
  tagline: 'Rauf aufs Kissen, die Flut kommt!',
  instructions: [
    'Wenn der Brei steigt, rette dich auf ein Kissen. A springt weit.',
    'Auf kleine Kissen passt eine Figur, auf große passen zwei.',
    'Bei Ebbe liegt Würfelzucker herum. Hol ihn dir, er zählt viel!',
  ],
  controls: { joystick: 'Laufen', a: 'Weiter Satz', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
