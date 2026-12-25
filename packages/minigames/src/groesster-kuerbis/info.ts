import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Größter Kürbis (MG-145, CHAOS-108): Auf einem Feld liegen Kürbisse nah und fern, jeder stellt
 * sich zu dem, den er für den größten hält. Kniff: Aus der niedrigen Kamera trickst die
 * Perspektive.
 */
export const GROESSTER_KUERBIS_INFO: MinigameInfo = {
  id: 'groesster-kuerbis',
  category: 'hybrid',
  title: 'Größter Kürbis',
  tagline: 'Von Weitem sieht jeder Kürbis klein aus.',
  instructions: [
    'Stell dich zu dem Kürbis, den du für den größten hältst.',
    'Was weit hinten steht, wirkt kleiner. Lauf hin und miss nach.',
    'Steht ihr zu zweit bei einem Kürbis, müsst ihr ihn teilen.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 51_550,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
