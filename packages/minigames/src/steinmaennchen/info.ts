import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Steinmännchen (MG-072, CHAOS-101): Steine zu einem Turm stapeln. Kniff: Flach steht sicher, hochkant bringt Höhe. Je höher der
 * Turm, desto mehr schiebt der Wind.
 */
export const STEINMAENNCHEN_INFO: MinigameInfo = {
  id: 'steinmaennchen',
  category: 'hybrid',
  title: 'Steinmännchen',
  tagline: 'Wer hoch hinaus will, braucht flache Freunde.',
  instructions: [
    'Die Krähe trägt deinen Stein. Mit A lässt sie ihn fallen.',
    'Mit B stellst du ihn hochkant. Das ist höher, aber wackliger.',
    'Oben pfeift der Wind. Steht dein Turm schief, bläst er ihn um.',
  ],
  controls: { joystick: null, a: 'Fallen lassen', b: 'Drehen' },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'cm',
  family: 'balance-stapeln',
  ipadZone: true,
};
