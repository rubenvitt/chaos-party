import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Leuchtturm-Blinken (MG-100, CHAOS-103): Der Badewannen-Leuchtturm blinkt ein Muster aus kurz und
 * lang, alle blinken weiter. Kniff: Jeder entscheidet selbst, wie viele Zeichen er wagt. Wer als
 * Einziger richtig liegt, fährt doppelt weit, und jeder Fehler macht Nebel für die nächste Runde.
 */
export const LEUCHTTURM_BLINKEN_INFO: MinigameInfo = {
  id: 'leuchtturm-blinken',
  category: 'arcade',
  title: 'Leuchtturm-Blinken',
  tagline: 'Kurz, lang, kurz, und wer hat das Licht ausgemacht?',
  instructions: [
    'Der Turm blinkt ein Muster. Blink so weiter, mit A kurz, B lang.',
    'Trau dich weit vor, allein richtig fährt dein Boot doppelt weit.',
    'Beim ersten Fehler ist Schluss, und der macht allen Nebel.',
  ],
  controls: { joystick: null, a: 'Kurz', b: 'Lang' },
  durationMs: 57_250,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Meter',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
