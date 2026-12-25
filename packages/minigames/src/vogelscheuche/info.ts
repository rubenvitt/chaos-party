import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Vogelscheuche (MG-162, CHAOS-110): eine Person hütet den Mais, die anderen picken ihn weg. Kniff:
 * Die Vogelscheuche kann sich nur rühren, solange keine Krähe sie ansieht.
 */
export const VOGELSCHEUCHE_INFO: MinigameInfo = {
  id: 'vogelscheuche',
  category: 'hybrid',
  title: 'Vogelscheuche',
  tagline: 'Sie bewegt sich nur, wenn keiner hinschaut.',
  instructions: [
    'Als Krähe hältst du A und pickst Mais. Dabei siehst du nichts.',
    'Schau sie an, dann erstarrt sie. Im Stehen nickst du bald ein.',
    'Als Vogelscheuche schleichst du dich an und rufst mit A Buh.',
  ],
  controls: { joystick: 'Laufen', a: 'Picken, Buh', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'board', withThree: true, withTwo: true },
};
