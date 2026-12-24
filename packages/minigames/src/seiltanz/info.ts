import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Seiltanz (MG-073, CHAOS-101): über ein Seil balancieren. Kniff: Rütteln trifft alle, auch einen selbst ein bisschen; wer bei
 * der Welle stillsteht, steckt sie weg.
 */
export const SEILTANZ_INFO: MinigameInfo = {
  id: 'seiltanz',
  category: 'physics',
  title: 'Seiltanz',
  tagline: 'Bitte nicht nach unten schauen. Da sitzt Publikum.',
  instructions: [
    'Schieb den Stick nach vorn zum Laufen, seitlich zum Ausgleichen.',
    'Mit A rüttelst du an allen Seilen, auch ein bisschen an deinem.',
    'Läuft eine Welle auf dich zu, bleib stehen und federe sie ab.',
  ],
  controls: { joystick: 'Balancieren', a: 'Rütteln', b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'balance-stapeln',
  ipadZone: true,
};
