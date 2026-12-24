import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Würstchenkanone (MG-070, CHAOS-100): mit der Würstchenkanone Kistentürme umschießen. Kniff:
 * Gelandete Würstchen bleiben als Hindernis liegen, zu hohe Schüsse landen auf der Nachbarbahn.
 */
export const WUERSTCHENKANONE_INFO: MinigameInfo = {
  id: 'wuerstchenkanone',
  category: 'physics',
  title: 'Würstchenkanone',
  tagline: 'Es geht um die Wurst.',
  instructions: [
    'Neig die Kanone mit dem Stick und schieß mit A auf den Turm.',
    'Triff ihn weit unten, dann kippt er schneller um.',
    'Deine Würstchen bleiben liegen! Zuerst 20 Kisten gewinnt.',
  ],
  controls: { joystick: 'Neigen', a: 'Schießen', b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zielen-werfen',
  ipadZone: true,
};
