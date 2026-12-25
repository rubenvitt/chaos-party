import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Bretter-Brücke (MG-176, CHAOS-111): zu zweit Bretter schleppen und eine Brücke bauen. Kniff: Das
 * Brett folgt der Mitte aus beiden Sticks; allein schleift man es nur mühsam über den Boden.
 */
export const BRETTER_BRUECKE_INFO: MinigameInfo = {
  id: 'bretter-bruecke',
  category: 'hybrid',
  title: 'Bretter-Brücke',
  tagline: 'Trocken rüber? Nur, wenn ihr euch einig seid.',
  instructions: [
    'Haltet A an beiden Enden, dann tragt ihr ein Brett.',
    'Bringt es zu eurem Steg. Lange Bretter zählen mehr.',
    'Lauft in dieselbe Richtung, sonst kommt ihr nicht vom Fleck.',
  ],
  controls: { joystick: 'Laufen', a: 'Anpacken', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'random', withThree: true, withTwo: true },
};
