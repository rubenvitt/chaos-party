import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kegelkugel-Allee (MG-012, CHAOS-95): Alle sind Kegel auf der Bahn. Kniff: Über kleine Kugeln
 * springt man (und kassiert dafür), großen kann man nur ausweichen.
 */
export const KEGELKUGEL_ALLEE_INFO: MinigameInfo = {
  id: 'kegelkugel-allee',
  category: 'arcade',
  title: 'Kegelkugel-Allee',
  tagline: 'Ihr seid die Kegel. Bleibt stehen!',
  instructions: [
    'Kommt eine kleine Kugel, spring mit A drüber. Das gibt Punkte!',
    'Über die großen kommst du nicht rüber. Lauf lieber zur Seite.',
    'Wirst du umgekegelt, verlierst du ein Herz. Ohne bist du raus.',
  ],
  controls: { joystick: 'Laufen', a: 'Hüpfen', b: null },
  durationMs: 30_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
