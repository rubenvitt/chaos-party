import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schneckenrennen (MG-081, CHAOS-102): A kriecht, B zieht einen ins Haus. Kniff: Pickt der Vogel
 * auf ein Haus, kullert es vorwärts. Wer sich erst im letzten Moment einzieht, kullert am weitesten.
 */
export const SCHNECKENRENNEN_INFO: MinigameInfo = {
  id: 'schneckenrennen',
  category: 'arcade',
  title: 'Schneckenrennen',
  tagline: 'Das langsamste Rennen der Welt. Mit Luftangriff.',
  instructions: [
    'Halt A und kriech los, so schnell eine Schnecke eben kann.',
    'Kommt ein Vogelschatten, verkriech dich mit B in deinem Haus.',
    'Pickt er aufs Haus, kullerst du vor. Knapp eingezogen am besten!',
  ],
  controls: { joystick: null, a: 'Kriechen', b: 'Ins Haus' },
  durationMs: 55_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'cm',
  family: 'rennen-parcours',
  ipadZone: true,
};
