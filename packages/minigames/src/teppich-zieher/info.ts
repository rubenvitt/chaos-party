import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Teppich-Zieher (MG-029, CHAOS-96): Auf dem Dachboden zählt nur, wer auf einem Teppich steht – und
 * A zieht ihn anderen unter den Füßen weg. Kniff: Wer zieht, steht still und ist wehrlos; schon ein
 * Anrempler wirft ihn um.
 */
export const TEPPICH_ZIEHER_INFO: MinigameInfo = {
  id: 'teppich-zieher',
  category: 'physics',
  title: 'Teppich-Zieher',
  tagline: 'Wackelt dein Teppich? Dann nichts wie runter!',
  instructions: [
    'Such dir einen Teppich und bleib drauf. Es passt nur eine Figur.',
    'Halt A, um anderen den Teppich unter den Füßen wegzuziehen.',
    'Wer zieht, ist wehrlos. Renn hinein und wirf die Person um!',
  ],
  controls: { joystick: 'Laufen', a: 'Ziehen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
