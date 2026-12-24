import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Brunnen-Eimer (MG-108, CHAOS-104): Unten füllt sich der Eimer von selbst, aber ein voller Eimer
 * zerrt am mürben Seil. Kniff: Wann du losdrehst und wie schnell, entscheidet, ob das Seil hält.
 */
export const BRUNNEN_EIMER_INFO: MinigameInfo = {
  id: 'brunnen-eimer',
  category: 'arcade',
  title: 'Brunnen-Eimer',
  tagline: 'Das Seil hält bestimmt. Es hat ja bisher auch gehalten.',
  instructions: [
    'Unten läuft dein Eimer voll, mit A kurbelst du ihn hoch.',
    'Knarzt das Seil, mach Pause oder kippe mit B Wasser aus.',
    'Reißt es, ist der Eimer weg. Das erste volle Fass gewinnt.',
  ],
  controls: { joystick: null, a: 'Kurbeln', b: 'Auskippen' },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Liter',
  family: 'zocken',
  ipadZone: true,
};
