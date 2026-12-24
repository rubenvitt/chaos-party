import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Luftmatratze (MG-051, CHAOS-99): Auf dem Teich pumpt jede Person ihre Matratze auf. Kniff: Ein Leck wandert
 * über die Matratze und wächst. B hält es zu, bis es geflickt ist, aber pumpen geht dabei nicht.
 */
export const LUFTMATRATZE_INFO: MinigameInfo = {
  id: 'luftmatratze',
  category: 'arcade',
  title: 'Luftmatratze',
  tagline: 'Pumpen, flicken, pumpen. Irgendwo pfeift es immer!',
  instructions: [
    'Pump mit A und lass dir Zeit. Wildes Hämmern bringt nichts.',
    'Spritzt es irgendwo, halt B, bis das Leck wieder dicht ist.',
    'Ist sie voll, kommt die nächste. Wer führt, hat öfter ein Leck.',
  ],
  controls: { joystick: null, a: 'Pumpen', b: 'Leck zuhalten' },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Luft',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
