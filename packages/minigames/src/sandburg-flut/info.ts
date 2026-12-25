import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Sandburg-Flut (MG-182, CHAOS-112): Jede Person hält ein Stück Mauer gegen immer größere Wellen.
 * Kniff: Ein Graben schickt die halbe Welle zur höchsten Mauer nebenan.
 */
export const SANDBURG_FLUT_INFO: MinigameInfo = {
  id: 'sandburg-flut',
  category: 'hybrid',
  title: 'Sandburg-Flut',
  tagline: 'Die Burg steht. Noch.',
  instructions: [
    'Halte A, bis dein Eimer voll ist, und lass dann los.',
    'Mit B gräbst du einen Graben zur höchsten Mauer.',
    'Rettet zusammen möglichst viele Türme vor den Wellen!',
  ],
  controls: { joystick: null, a: 'Sand schaufeln', b: 'Graben' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
