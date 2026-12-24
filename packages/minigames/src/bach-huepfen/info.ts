import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Bach-Hüpfen (MG-082, CHAOS-102): von Stein zu Stein über den Bach und wieder zurück. Kniff:
 * Manche Steine sind Schildkröten. Die tauchen ab, sobald ihnen einer zu lange auf dem Rücken steht.
 */
export const BACH_HUEPFEN_INFO: MinigameInfo = {
  id: 'bach-huepfen',
  category: 'arcade',
  title: 'Bach-Hüpfen',
  tagline: 'Dieser Stein hat gerade geblinzelt.',
  instructions: [
    'Ziel mit dem Stick auf den nächsten Stein und spring mit A.',
    'Schildkröten tragen dich nur kurz, dann tauchen sie ab.',
    'Hüpf hin und her. Wer zuerst alle Steine schafft, gewinnt.',
  ],
  controls: { joystick: 'Zielen', a: 'Springen', b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Steine',
  family: 'rennen-parcours',
  ipadZone: true,
};
