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
  tagline: 'Wenn die Musik stoppt: schnell zur Mitte!',
  instructions: [
    'Das Rampenlicht zählt für die Person, die ihm am nächsten ist.',
    'Stockt die Musik, ruckt die Scheibe: Lauf zur Mitte!',
    'A rempelt. Runterfallen kostet 3, Rauswurf bringt 3.',
  ],
  controls: { joystick: 'Tanzen', a: 'Rempeln', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
