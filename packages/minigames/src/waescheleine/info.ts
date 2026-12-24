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
    'Drück A, wenn ein Wäschestück genau unter der Klammer hängt.',
    'Große Laken bringen am meisten, kleine Socken nur ein bisschen.',
    'Achte auf den Wind, er schiebt die Leine. Daneben kostet Zeit.',
  ],
  controls: { joystick: null, a: 'Klammern', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
