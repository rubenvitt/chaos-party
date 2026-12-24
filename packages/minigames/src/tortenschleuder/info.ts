import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Tortenschleuder (MG-020, CHAOS-95): Ein Clown-Roboter bewirft alle ringsum mit Torten. Kniff:
 * Am Topfdeckel prallen Torten ab und fliegen zu einer Nachbarin weiter; der Deckel hält drei aus,
 * im letzten Moment gehoben kostet es ihn nichts.
 */
export const TORTENSCHLEUDER_INFO: MinigameInfo = {
  id: 'tortenschleuder',
  category: 'arcade',
  title: 'Tortenschleuder',
  tagline: 'Deckel hoch und zurück damit!',
  instructions: [
    'Halt A, dann hebst du den Deckel. Drei Torten hält er aus.',
    'Hebst du ihn erst im letzten Moment, geht er nicht kaputt.',
    'Ziel mit dem Stick, dann klatscht die Torte jemand anderem hin.',
  ],
  controls: { joystick: 'Zielen', a: 'Deckel (halten)', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
