import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pizzateig-Wirbel (MG-222, CHAOS-109): Teig hochwerfen und in der Luft drehen, dabei wird er
 * größer. Kniff: Der Schwung läuft nach. Wer erst bei der richtigen Größe aufhört, hat schon einen
 * Fladen mit Loch. A fängt ihn auch mitten in der Luft.
 */
export const PIZZATEIG_WIRBEL_INFO: MinigameInfo = {
  id: 'pizzateig-wirbel',
  category: 'physics',
  title: 'Pizzateig-Wirbel',
  tagline: 'Hoch damit! Aber bitte ohne Loch.',
  instructions: [
    'Wirf den Teig mit A hoch und dreh ihn in der Luft mit B.',
    'Drehst du ihn, wächst er weiter, bis du ihn mit A fängst.',
    'Er muss zwischen Grün und Rot passen. Zu wild, und er reißt.',
  ],
  controls: { joystick: null, a: 'Werfen, Fangen', b: 'Drehen' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
