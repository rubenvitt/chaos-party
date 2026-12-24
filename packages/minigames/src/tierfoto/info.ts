import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Tierfoto (MG-049, CHAOS-98): Tiere flitzen durch den Bilderrahmen; auslösen, wenn das eigene (mit
 * Schal in der eigenen Farbe) in der Mitte ist. Kniff: Nur sechs Bilder auf dem Film, und
 * Fotobomber verderben die Aufnahme. Manchmal lohnt es sich, eines durchlaufen zu lassen.
 */
export const TIERFOTO_INFO: MinigameInfo = {
  id: 'tierfoto',
  category: 'arcade',
  title: 'Tierfoto',
  tagline: 'Bitte recht freundlich, und zwar in der Mitte!',
  instructions: [
    'Drück A, wenn dein Tier mitten im Bild ist.',
    'Drängelt sich ein anderes Tier dazu, ist das Foto fast futsch.',
    'Du hast nur sechs Bilder. Wart lieber auf den richtigen Moment.',
  ],
  controls: { joystick: null, a: 'Auslösen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
