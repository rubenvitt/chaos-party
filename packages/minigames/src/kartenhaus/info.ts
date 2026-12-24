import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kartenhaus (MG-074, CHAOS-101): Karten anlegen, wenn das Zittern ruhig ist. Kniff: Ein Nieser rüttelt an allen Häusern, am
 * eigenen am wenigsten. Fertige Stockwerke sind sicher.
 */
export const KARTENHAUS_INFO: MinigameInfo = {
  id: 'kartenhaus',
  category: 'hybrid',
  title: 'Kartenhaus',
  tagline: 'Ruhige Hand gesucht. Schnupfen bitte draußen lassen.',
  instructions: [
    'Leg mit A eine Karte, sobald deine Hand kurz ruhig ist.',
    'Fertige Stockwerke sind sicher, offene fallen beim Wackeln um.',
    'Mit B niest du allen ins Haus. Deins wackelt am wenigsten.',
  ],
  controls: { joystick: null, a: 'Karte legen', b: 'Niesen' },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'balance-stapeln',
  ipadZone: true,
};
