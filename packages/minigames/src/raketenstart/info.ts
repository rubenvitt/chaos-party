import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Raketenstart (MG-190, CHAOS-112): Im Countdown zieht jede Person ihren Hebel. Kniff: Je später,
 * desto mehr Punkte, aber ein einziger zu später Hebel lässt den Start für alle verpuffen. Nach
 * jedem Start tauschen die Hebel die Plätze.
 */
export const RAKETENSTART_INFO: MinigameInfo = {
  id: 'raketenstart',
  category: 'arcade',
  title: 'Raketenstart',
  tagline: 'Drei, zwei, eins, und bitte nicht zu spät!',
  instructions: [
    'Deine Lampe zeigt dir, ob du A oder B drücken musst.',
    'Drück so knapp wie möglich vor dem Start.',
    'Kommt jemand zu spät, verpufft der Schub für euch alle.',
  ],
  controls: { joystick: null, a: 'Hebel A', b: 'Hebel B' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
