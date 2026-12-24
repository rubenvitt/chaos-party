import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Klopapier-Abhang (MG-086, CHAOS-102): Rollen kullern den Hang hinunter und wickeln sich dabei ab.
 * Kniff: Klein ist schnell, aber jeder Kiesel stört. Fremdes Papier macht wieder dick.
 */
export const KLOPAPIER_ABHANG_INFO: MinigameInfo = {
  id: 'klopapier-abhang',
  category: 'physics',
  title: 'Klopapier-Abhang',
  tagline: 'Dreilagig, extra weich und völlig außer Kontrolle.',
  instructions: [
    'Stups deine Rolle mit dem Stick an und lenk sie dann bergab.',
    'Je mehr Papier weg ist, desto schneller und wackliger wirst du.',
    'Wickel fremdes Papier auf, bevor deine Rolle leer ist.',
  ],
  controls: { joystick: 'Lenken', a: null, b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'rennen-parcours',
  ipadZone: true,
};
