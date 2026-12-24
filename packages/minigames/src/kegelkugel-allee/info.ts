import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kegelkugel-Allee (MG-012, CHAOS-95): Alle sind Kegel auf der Bahn. Kniff: Über kleine Kugeln
 * springt man (und kassiert dafür), großen kann man nur ausweichen.
 */
export const KEGELKUGEL_ALLEE_INFO: MinigameInfo = {
  id: 'kegelkugel-allee',
  category: 'arcade',
  title: 'Kegelkugel-Allee',
  tagline: 'Ihr seid die Kegel – bleibt stehen!',
  instructions: [
    'A = hüpfen. Über kleine Kugeln springen gibt Extrapunkte.',
    'Große Kugeln sind zu hoch: Lauf zur Seite!',
    'Umgekegelt kostet ein Herz. Ohne Herzen bist du raus.',
  ],
  controls: { joystick: 'Laufen', a: 'Hüpfen', b: null },
  durationMs: 30_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
