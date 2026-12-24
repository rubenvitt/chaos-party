import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Nussregen-Netz (MG-001, Pilotwelle CHAOS-91): Eichhörnchen werfen Nüsse aus der Baumkrone,
 * alle fangen sie mit dem Kescher. Kniff: A schwingt den Kescher weit, danach ist man 1 s lahm;
 * faule Nüsse stinken (kurz langsamer, Abzug).
 */
export const NUSSREGEN_NETZ_INFO: MinigameInfo = {
  id: 'nussregen-netz',
  category: 'hybrid',
  title: 'Nussregen-Netz',
  tagline: 'Die Eichhörnchen werfen Nüsse. Fang sie mit dem Kescher!',
  instructions: [
    'Halt den Kescher unter die Nüsse, am besten genau mittig.',
    'Mit A schwingst du ihn richtig weit, bist danach aber kurz lahm.',
    'Lass grüne Nüsse ohne Hut fallen. Die sind faul und stinken!',
  ],
  controls: { joystick: 'Laufen', a: 'Weit schwingen', b: null },
  durationMs: 25_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
