import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Melonen-Volley (MG-173, CHAOS-111): Volleyball über die Hecke. Kniff: Die Melone wird mit jedem
 * Schlag weicher und platzt irgendwann. Wer mitzählt, reicht sie rechtzeitig weiter.
 */
export const MELONEN_VOLLEY_INFO: MinigameInfo = {
  id: 'melonen-volley',
  category: 'physics',
  title: 'Melonen-Volley',
  tagline: 'Lang hält die Melone das nicht mehr aus.',
  instructions: [
    'Lauf unter die Melone und schlag sie über die Hecke.',
    'Nach jedem Schlag wird sie weicher. Bei wem platzt sie?',
    'Früh getroffen fliegt sie schneller, leidet aber doppelt.',
  ],
  controls: { joystick: 'Laufen', a: 'Schlagen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'board', withThree: true, withTwo: true },
};
