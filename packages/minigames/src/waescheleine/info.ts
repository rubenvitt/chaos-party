import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wäscheleine im Wind (MG-035, CHAOS-97): Auf vier Leinen flattert dieselbe Wäsche vorbei, jede
 * Person klammert an ihrer fest. Kniff: Böen treiben die Leinen mitten im Flug an oder bremsen
 * sie; wer nur mitzählt, klammert daneben.
 */
export const WAESCHELEINE_INFO: MinigameInfo = {
  id: 'waescheleine',
  category: 'arcade',
  title: 'Wäscheleine im Wind',
  tagline: 'Klammer die Wäsche fest, bevor der Wind sie holt!',
  instructions: [
    'A klammert, wenn ein Wäschestück genau unter der Klammer ist.',
    'Socke 1, Hemd 2, Laken 8. Genau getroffen: 1 mehr.',
    'Böen treiben die Leine an. Ins Leere geklammert? Kurz warten.',
  ],
  controls: { joystick: null, a: 'Klammern', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
