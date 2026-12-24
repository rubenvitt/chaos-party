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
    'Schnapp Murmeln, bevor der Roboter sie frisst. Gold zählt 3.',
    'Lauf gegen den Sog an! Eingesaugt kostet 3 Punkte.',
    'Ist er satt, pustet er alles wieder raus: Bleib nah dran!',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Murmeln',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
