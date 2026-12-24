import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pilzpflücker (MG-003, CHAOS-94): Pilze wachsen im Moos und zählen immer mehr, bis sie platzen.
 * Kniff: Ein Tritt gegen einen Fliegenpilz zündet eine Sporenwolke; wer drinsteht, niest.
 */
export const PILZPFLUECKER_INFO: MinigameInfo = {
  id: 'pilzpfluecker',
  category: 'arcade',
  title: 'Pilzpflücker',
  tagline: 'Pflück die Pilze groß, aber bevor sie platzen!',
  instructions: [
    'Lass die Pilze schön groß werden, dann zählen sie viel mehr.',
    'Pflück sie mit A, bevor sie platzen oder jemand schneller ist.',
    'Tritt mit A gegen einen Fliegenpilz und renn. Hatschi!',
  ],
  controls: { joystick: 'Laufen', a: 'Pflücken', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
