import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Spieluhr-Tanzfläche (MG-026, CHAOS-96): Rempeln auf der drehenden Scheibe einer Spieluhr. Das
 * Rampenlicht gehört, wer am nächsten an seiner Mitte tanzt. Kniff: Bleibt die Musik stehen, ruckt
 * die Scheibe zurück und schleudert alle nach außen.
 */
export const SPIELUHR_TANZFLAECHE_INFO: MinigameInfo = {
  id: 'spieluhr-tanzflaeche',
  category: 'physics',
  title: 'Spieluhr-Tanzfläche',
  tagline: 'Wenn die Musik stoppt, schnell zur Mitte!',
  instructions: [
    'Tanz im Rampenlicht. Es zählt, wer ihm am nächsten ist.',
    'Stockt die Musik, ruckt die Scheibe. Dann ab in die Mitte!',
    'Mit A rempelst du andere runter. Fall bloß nicht selbst!',
  ],
  controls: { joystick: 'Tanzen', a: 'Rempeln', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
