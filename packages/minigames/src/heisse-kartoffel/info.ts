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
    'A gibt die Kartoffel weiter, aber nur, während sie glüht.',
    'Je heißer sie ist, desto mehr Punkte bringt das Weitergeben.',
    'Platzt sie bei dir, verlierst du 6. Keiner weiß, wann!',
  ],
  controls: { joystick: null, a: 'Weitergeben', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
