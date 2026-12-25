import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Leuchtturmwärter (MG-165, CHAOS-110): eine Person dreht das Licht, Enten schleichen zur Insel.
 * Kniff: Im Licht ist sicher, wer stillhält, aber die Wellen schieben ihn zurück.
 */
export const LEUCHTTURMWAERTER_INFO: MinigameInfo = {
  id: 'leuchtturmwaerter',
  category: 'hybrid',
  title: 'Leuchtturmwärter',
  tagline: 'Wer im Licht noch paddelt, treibt zurück.',
  instructions: [
    'Als Wärter drehst du das Licht und ertappst paddelnde Enten.',
    'Als Ente schwimmst du zur Insel. Im Licht hältst du ganz still.',
    'Flackert die Lampe, geht sie gleich aus. Dann schwimm los.',
  ],
  controls: { joystick: 'Drehen, Paddeln', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'random', withThree: true, withTwo: true },
};
