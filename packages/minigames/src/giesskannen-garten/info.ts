import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Gießkannen-Garten (MG-063, CHAOS-100): alle Blumen wachsen gemischt in einem Beet. Kniff:
 * Wasser auf fremden Blumen lässt dort Unkraut wachsen, das ihre Gärtnerin erst wegspülen muss.
 */
export const GIESSKANNEN_GARTEN_INFO: MinigameInfo = {
  id: 'giesskannen-garten',
  category: 'arcade',
  title: 'Gießkannen-Garten',
  tagline: 'Wasser marsch, aber bitte ins eigene Beet.',
  instructions: [
    'Lenk den Strahl mit dem Stick und gieß mit A deine Blumen.',
    'Große Blüten lohnen sich am meisten, brauchen aber Geduld.',
    'Gießt du fremde Blumen, wuchert dort das Unkraut.',
  ],
  controls: { joystick: 'Strahl lenken', a: 'Gießen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zielen-werfen',
  ipadZone: true,
};
