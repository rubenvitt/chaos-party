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
  tagline: 'Bitte recht freundlich – und zwar in der Mitte!',
  instructions: [
    'A löst aus, wenn dein Tier mitten im Rahmen ist: bis 10 Punkte.',
    'Ein anderes Tier direkt daneben ist ein Fotobomber: nur 2.',
    'Du hast nur 6 Bilder. Lass schlechte Gelegenheiten vorbei!',
  ],
  controls: { joystick: null, a: 'Auslösen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
