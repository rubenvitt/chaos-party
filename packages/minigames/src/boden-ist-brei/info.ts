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
    'Steigt der Brei, sind nur Kissen sicher. A = weiter Satz.',
    'Kleine Kissen tragen 1, große 2. Mehr? Dann sinken sie!',
    'Bei Ebbe liegen Zuckerwürfel herum: 12 Punkte je Stück.',
  ],
  controls: { joystick: 'Laufen', a: 'Weiter Satz', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
