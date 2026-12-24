import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Heiße Kartoffel (MG-050, CHAOS-98): Zwei Kartoffeln wandern ums Feuer. Weitergeben geht nur,
 * während sie glühen, und je heißer, desto mehr Punkte bringt es. Kniff: Niemand weiß, wann sie
 * platzen; wer sie zu lange behält, verliert.
 */
export const HEISSE_KARTOFFEL_INFO: MinigameInfo = {
  id: 'heisse-kartoffel',
  category: 'hybrid',
  title: 'Heiße Kartoffel',
  tagline: 'Behalten macht reich. Oder rußig.',
  instructions: [
    'Du hast die Kartoffel? Wirf sie mit A weiter, wenn sie glüht.',
    'Je heißer sie beim Weitergeben ist, desto mehr Punkte gibt es.',
    'Warte aber nicht zu lange. Platzt sie bei dir, wird es teuer!',
  ],
  controls: { joystick: null, a: 'Weitergeben', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
