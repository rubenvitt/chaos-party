import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Tablett-Kellner (MG-071, CHAOS-101): Gläser auf dem Tablett durchs Lokal tragen. Kniff: Bei jedem Ruck rutschen sie auf dem
 * Tablett, die äußeren fallen zuerst. Stillstehen rückt sie wieder zurecht.
 */
export const TABLETT_KELLNER_INFO: MinigameInfo = {
  id: 'tablett-kellner',
  category: 'physics',
  title: 'Tablett-Kellner',
  tagline: 'Ein Tablett, sechs Gläser, null Haftung.',
  instructions: [
    'Hol dir am Tresen ein volles Tablett und bring es zu Gästen.',
    'Lauf weich an und nimm die Kurven sanft, sonst rutscht alles.',
    'Rempelt dich wer, halt kurz an und rück die Gläser zurecht.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Gläser',
  family: 'balance-stapeln',
  ipadZone: true,
};
