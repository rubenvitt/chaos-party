import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Eiswagen (MG-153, CHAOS-109): Kugeln in der bestellten Reihenfolge auf die Waffel setzen und
 * abgeben. Kniff: Kommt die Sonne hinter der Wolke hervor, schmilzt jede Kugel auf der Waffel.
 * Lieber ein kleines Eis abgeben als ein großes, das tropft?
 */
export const EISWAGEN_INFO: MinigameInfo = {
  id: 'eiswagen',
  category: 'hybrid',
  title: 'Eiswagen',
  tagline: 'Schnell, bevor es Soße wird!',
  instructions: [
    'Wähl mit dem Stick die Sorte und setz mit A Kugel auf Kugel.',
    'Mit B gibst du die Waffel ab, auch wenn noch Kugeln fehlen.',
    'Scheint die Sonne, schmilzt dir das Eis in der Hand weg.',
  ],
  controls: { joystick: 'Sorte wählen', a: 'Kugel', b: 'Abgeben' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
