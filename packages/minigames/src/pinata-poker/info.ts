import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Piñata-Poker (MG-109, CHAOS-104): Die Piñata schwingt reihum. Kniff: Wer sie platzen lässt, bekommt
 * alles, was drin ist, und das sind manchmal Bienen. Kleine Klopfer verraten etwas über den Inhalt.
 */
export const PINATA_POKER_INFO: MinigameInfo = {
  id: 'pinata-poker',
  category: 'arcade',
  title: 'Piñata-Poker',
  tagline: 'Süßigkeiten oder Bienen? Du hast den Stock in der Hand.',
  instructions: [
    'Schwingt die Piñata zu dir, haust du mit A fest zu.',
    'Mit B klopfst du nur. Oder du duckst dich und tust nichts.',
    'Wer sie platzen lässt, bekommt alles, auch die Bienen!',
  ],
  controls: { joystick: null, a: 'Zuhauen', b: 'Klopfen' },
  durationMs: 58_000,
  warmupMs: 12_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Bonbons',
  family: 'zocken',
  ipadZone: true,
};
