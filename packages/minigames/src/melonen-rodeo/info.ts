import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Melonen-Rodeo (MG-027, CHAOS-96): Auf rollenden Melonen reiten und andere rammen. Nach drei
 * Treffern platzt die Melone. Kniff: Zu Fuß ist man langsamer, aber nicht umzuwerfen – und kann
 * selbst Melonen eintreten.
 */
export const MELONEN_RODEO_INFO: MinigameInfo = {
  id: 'melonen-rodeo',
  category: 'physics',
  title: 'Melonen-Rodeo',
  tagline: 'Oben bleiben, bis die anderen platzen.',
  instructions: [
    'Bleib auf deiner Melone, jede Sekunde zählt. A gibt dir Schub.',
    'Ramm die anderen! Nach drei Rissen platzt ihre Melone.',
    'Zu Fuß trittst du mit A Melonen ein oder steigst wieder auf.',
  ],
  controls: { joystick: 'Rollen', a: 'Schub/Treten', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
