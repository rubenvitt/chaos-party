import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Autoscooter-Markt (MG-134, CHAOS-107): Wer von hinten auffährt, nimmt Glühbirnen mit, frontal
 * kracht es nur. Kniff: Zweimal wird die Bahn zu Eis, dann fährt man, wohin der Schwung will, und
 * der eigene Rücken liegt offen.
 */
export const AUTOSCOOTER_MARKT_INFO: MinigameInfo = {
  id: 'autoscooter-markt',
  category: 'physics',
  title: 'Autoscooter-Markt',
  tagline: 'Von hinten kracht es am schönsten!',
  instructions: [
    'Fahr anderen hinten rein, dann springen Glühbirnen zu dir.',
    'Je mehr Schwung du hast, desto mehr Birnen gibt es.',
    'Wird die Bahn zu Eis, lenk früh und pass auf dein Heck auf.',
  ],
  controls: { joystick: 'Fahren', a: null, b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Birnen',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
