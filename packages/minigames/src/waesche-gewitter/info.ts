import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wäsche vor dem Gewitter (MG-184, CHAOS-112): Wäsche von der langen Leine holen, bevor der Regen
 * sie erreicht. Kniff: Die Regenwand kommt von rechts, die bequeme Wäsche hängt links. Böen reißen
 * allen, die weiterlaufen, den halben Stapel aus dem Arm.
 */
export const WAESCHE_GEWITTER_INFO: MinigameInfo = {
  id: 'waesche-gewitter',
  category: 'arcade',
  title: 'Wäsche vorm Gewitter',
  tagline: 'Oma hat gerade erst aufgehängt!',
  instructions: [
    'Pflück mit A Wäsche und trag sie nach links in den Korb.',
    'Bleib bei einer Bö stehen, sonst fliegt dir die Hälfte weg.',
    'Holt die rechte Seite zuerst. Von dort kommt der Regen!',
  ],
  controls: { joystick: 'Laufen', a: 'Pflücken', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
