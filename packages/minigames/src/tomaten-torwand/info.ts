import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Tomaten-Torwand (MG-066, CHAOS-100): eine Torwand, deren Löcher sich wie Münder öffnen und
 * schließen. Kniff: Man wirft, bevor der Mund offen ist, und wer geschlossene Lippen trifft,
 * bekommt die Tomate zurück.
 */
export const TOMATEN_TORWAND_INFO: MinigameInfo = {
  id: 'tomaten-torwand',
  category: 'arcade',
  title: 'Tomaten-Torwand',
  tagline: 'Mund auf, Tomate rein.',
  instructions: [
    'Such dir mit dem Stick einen Mund aus und wirf mit A.',
    'Wirf schon, wenn die Lippen zucken. Die Tomate braucht etwas.',
    'Ist der Mund noch zu, hast du die Tomate im Gesicht!',
  ],
  controls: { joystick: 'Mund wählen', a: 'Werfen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zielen-werfen',
  ipadZone: true,
};
