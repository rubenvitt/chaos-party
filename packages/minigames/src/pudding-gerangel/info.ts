import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pudding-Gerangel (M3, Kategorie Physik, CHAOS-29/31; Konzeptvergleich EXP-006): Alle
 * rangeln auf einem riesigen Wackelpudding um den Kirschfleck. Der Pudding kippt dorthin, wo
 * alle stehen, ein Rührlöffel fegt herum, Rempler schubsen in die Sahne.
 */
export const PUDDING_GERANGEL_INFO: MinigameInfo = {
  id: 'pudding-gerangel',
  category: 'physics',
  title: 'Pudding-Gerangel',
  tagline: 'Wer hält sich auf der Kirsche, wenn der Pudding wackelt?',
  instructions: [
    'Stell dich auf den Kirschfleck und bleib da, so lange es geht.',
    'Der Pudding kippt dahin, wo alle stehen. Fall nicht runter!',
    'Mit A rempelst du andere weg, am besten die mit der Krone.',
  ],
  controls: { joystick: 'Laufen', a: 'Rempeln', b: null },
  durationMs: 39_000,
  warmupMs: 12_000,
  physics: true,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
