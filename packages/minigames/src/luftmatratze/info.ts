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
    'A pumpt. Lass die Pumpe hochkommen, Hämmern bringt nichts.',
    'Es spritzt? B halten, bis das Leck dicht ist. Es wächst sonst.',
    'Voll? Die nächste kommt. Wer führt, bekommt öfter ein Leck.',
  ],
  controls: { joystick: null, a: 'Pumpen', b: 'Leck zuhalten' },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Luft',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
