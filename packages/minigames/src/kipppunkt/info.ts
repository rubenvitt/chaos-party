import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kipppunkt (MG-220, CHAOS-108): Ein krummes Ding liegt auf einem Brett, darunter wandert ein
 * Keil. A stoppt ihn dort, wo es balanciert. Kniff: Danach wird es ausprobiert, und Eisenteile
 * verschieben den Schwerpunkt.
 */
export const KIPPPUNKT_INFO: MinigameInfo = {
  id: 'kipppunkt',
  category: 'physics',
  title: 'Kipppunkt',
  tagline: 'Eine krumme Kartoffel hat auch ihren Schwerpunkt.',
  instructions: [
    'Ein Keil wandert unter dem krummen Ding hin und her.',
    'Stopp ihn mit A genau da, wo es im Gleichgewicht liegt.',
    'Achte auf Eisen, das ist viel schwerer, als es aussieht.',
  ],
  controls: { joystick: null, a: 'Keil stoppen', b: null },
  durationMs: 56_550,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
