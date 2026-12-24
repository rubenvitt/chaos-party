import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kreisel-Kampf (MG-060, CHAOS-99): Erst den Kreisel mit Stick-Kreisen aufziehen, dann in der Schüssel kämpfen.
 * Kniff: Mehr Schwung gibt mehr Wucht, doch über dem Strich klemmt die Schnur und der Schwung ist weg.
 */
export const KREISEL_KAMPF_INFO: MinigameInfo = {
  id: 'kreisel-kampf',
  category: 'physics',
  title: 'Kreisel-Kampf',
  tagline: 'Aufziehen, loslassen, wegrempeln!',
  instructions: [
    'Erst im Kreis drehen: Das zieht deinen Kreisel auf.',
    'Dann lenken und rammen. Der letzte Kreisel holt am meisten.',
    'Genau bis zum Strich! Darüber klemmt die Schnur. 3 Runden.',
  ],
  controls: { joystick: 'Drehen, Lenken', a: null, b: null },
  durationMs: 48_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
