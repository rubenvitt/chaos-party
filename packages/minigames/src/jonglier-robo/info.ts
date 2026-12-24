import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Jonglier-Robo (MG-078, CHAOS-101): Bälle mit links (A) und rechts (B) fangen und hochwerfen. Kniff: Es werden immer mehr Bälle,
 * und dazwischen fliegt eine Gummiente, die man fallen lässt.
 */
export const JONGLIER_ROBO_INFO: MinigameInfo = {
  id: 'jonglier-robo',
  category: 'arcade',
  title: 'Jonglier-Robo',
  tagline: 'Zwei Hände, vier Bälle, eine Ente. Was soll schiefgehen?',
  instructions: [
    'Fang links mit A und rechts mit B, kurz bevor der Ball landet.',
    'Je mehr Bälle du in der Luft hältst, desto mehr zählt jeder.',
    'Die Gummiente lässt du fallen. Sie mag nicht gefangen werden.',
  ],
  controls: { joystick: null, a: 'Links fangen', b: 'Rechts fangen' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'balance-stapeln',
  ipadZone: true,
};
