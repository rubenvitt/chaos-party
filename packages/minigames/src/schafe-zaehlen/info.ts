import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schafe zählen (MG-141, CHAOS-108): Schafe rennen auf vier Bahnen über den Zaun, danach stellt
 * jeder seine Zahl geheim am Auswahl-Rad ein. Kniff: Wölfe im Schafspelz zählen nicht, und die
 * Herden wachsen.
 */
export const SCHAFE_ZAEHLEN_INFO: MinigameInfo = {
  id: 'schafe-zaehlen',
  category: 'hybrid',
  title: 'Schafe zählen',
  tagline: 'Bitte nicht einschlafen, du musst noch mitzählen.',
  instructions: [
    'Zähl die Schafe, die über den Zaun hüpfen.',
    'Wölfe im Schafspelz verrät der graue Schwanz. Zähl sie nicht.',
    'Dreh dann am Handy deine Zahl ein. Knapp daneben zählt auch.',
  ],
  controls: { joystick: 'Zahl drehen', a: 'Festlegen', b: null },
  durationMs: 59_400,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
  secretChoice: true,
};
