import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Fass ins Tor (MG-175, CHAOS-111): ein Fass mit Delle ins gegnerische Tor rollen. Kniff: Ein Fass
 * rollt nur quer zu seiner Achse; geradeaus geht es, wenn beide Enden gleich viel Druck bekommen.
 */
export const FASS_INS_TOR_INFO: MinigameInfo = {
  id: 'fass-ins-tor',
  category: 'physics',
  title: 'Fass ins Tor',
  tagline: 'Es rollt überallhin, nur nicht geradeaus.',
  instructions: [
    'Schiebt das Fass gemeinsam in das Tor der anderen.',
    'Drückst du an einem Ende, dreht es sich zur Seite.',
    'Mit Anlauf schiebst du viel stärker als im Stehen.',
  ],
  controls: { joystick: 'Schieben', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'board', withThree: true, withTwo: true },
};
