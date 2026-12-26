import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kuckucks-Klatsche – Arcade-Minispiel nur mit Knopf A (CHAOS-54, EXP-016): Reflex und
 * Aufmerksamkeit statt Wettrennen. Jede Person hat ihre eigene Tür im Kuckuckshaus; wer zu
 * lahm ist, verliert den Kuckuck nach dem Gong an die anderen.
 */
export const KUCKUCKS_KLATSCHE_INFO: MinigameInfo = {
  id: 'kuckucks-klatsche',
  category: 'arcade',
  title: 'Kuckucks-Klatsche',
  tagline: 'Die Kuckucksuhr spinnt. Klatsch deinen Kuckuck!',
  instructions: [
    'Schaut dein Kuckuck aus der Tür, hau schnell auf A!',
    'Trödelst du, ertönt der Gong und alle dürfen ihn klatschen.',
    'Bei Ente, Socke und Blume Finger weg, sonst wird dir schwindlig.',
  ],
  controls: { joystick: null, a: 'Klatschen', b: null },
  durationMs: 40_000,
  warmupMs: 12_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
