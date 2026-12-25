import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Laken-Schleuder (MG-225, CHAOS-111): zwei halten ein Bettlaken und schleudern Wasserbomben über
 * die Hecke. Kniff: Wer zuerst zieht, bestimmt die Richtung; nur gleichzeitig fliegt sie gerade.
 */
export const LAKEN_SCHLEUDER_INFO: MinigameInfo = {
  id: 'laken-schleuder',
  category: 'physics',
  title: 'Laken-Schleuder',
  tagline: 'Eins, zwei, hopp! Und dann schnell in Deckung.',
  instructions: [
    'Halte A, um das Laken zu dir zu ziehen und zu fangen.',
    'Zieht beim Hopp gemeinsam, dann fliegt die Bombe geradeaus.',
    'Zieht ihr beim Fangen beide, platzt sie euch im Laken.',
  ],
  controls: { joystick: null, a: 'Laken ziehen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'random', withThree: true, withTwo: true },
};
