import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Saugroboter-Sog (MG-018, CHAOS-95): Ein Saugroboter zieht Murmeln und Figuren zu sich. Kniff:
 * Ist er satt, pustet er alles in die Gegenrichtung wieder heraus, auch die Murmeln.
 */
export const SAUGROBOTER_SOG_INFO: MinigameInfo = {
  id: 'saugroboter-sog',
  category: 'physics',
  title: 'Saugroboter-Sog',
  tagline: 'Rette die Murmeln vor dem Roboter!',
  instructions: [
    'Schnapp dir Murmeln, bevor der Roboter sie frisst.',
    'Lauf gegen den Sog an, sonst landest du selbst im Beutel.',
    'Ist er satt, spuckt er alles wieder aus. Dann sei in der Nähe!',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Murmeln',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
