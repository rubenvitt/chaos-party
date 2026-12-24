import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kanu-Paddel (MG-039, CHAOS-97): Wettrennen über den Teich, nur mit linkem und rechtem Paddel.
 * Kniff: Gleichmäßiger Wechsel bringt mehr Fahrt als Hämmern, und Strudel zwingen aus dem Takt:
 * Dann hilft nur mehrmals dieselbe Seite.
 */
export const KANU_PADDEL_INFO: MinigameInfo = {
  id: 'kanu-paddel',
  category: 'arcade',
  title: 'Kanu-Paddel',
  tagline: 'Links, rechts, links, ... Strudel! Links, links, links!',
  instructions: [
    'Paddel abwechselnd links und rechts, schön gleichmäßig.',
    'Hektik bremst dich. Mit ruhigen Schlägen bist du zuerst im Ziel.',
    'Dreht dich ein Strudel, paddel dort, wohin du abdriftest.',
  ],
  controls: { joystick: null, a: 'Links', b: 'Rechts' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'timing-rhythmus',
  ipadZone: true,
};
