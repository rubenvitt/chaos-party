import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Knopfkante (MG-213, CHAOS-104): Knöpfe flitzen über den Nähtisch. Je näher an der hinteren Kante,
 * desto mehr zählen sie. Kniff: Gewertet wird erst am Schluss der Runde, bis dahin darf geschubst
 * werden.
 */
export const KNOPFKANTE_INFO: MinigameInfo = {
  id: 'knopfkante',
  category: 'physics',
  title: 'Knopfkante',
  tagline: 'Fast perfekt. Dann kam der Knopf von nebenan.',
  instructions: [
    'Dein Fingerhut wandert, mit A hältst du ihn an und holst aus.',
    'Lass los, und dein Knopf flitzt Richtung Tischkante.',
    'Ganz hinten zählt er am meisten, unten gar nicht. Schubs mit!',
  ],
  controls: { joystick: null, a: 'Schnipsen', b: null },
  durationMs: 48_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zocken',
  ipadZone: true,
};
