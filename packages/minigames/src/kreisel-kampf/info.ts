import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kreisel-Kampf (MG-060, CHAOS-99): Erst den Kreisel mit Stick-Kreisen aufziehen, dann in der Schüssel kämpfen.
 * Kniff: Mehr Schwung gibt mehr Wucht, doch über dem Strich klemmt die Schnur und der Schwung ist weg.
 */
export const KREISEL_KAMPF_INFO: MinigameInfo = {
  id: 'kreisel-kampf',
  category: 'physics',
  title: 'Kreisel-Kampf',
  tagline: 'Aufziehen, loslassen, wegrempeln!',
  instructions: [
    'Dreh den Stick im Kreis und zieh deinen Kreisel auf.',
    'Hör genau am Strich auf, sonst klemmt dir die Schnur.',
    'Dann lenk und ramm die anderen, bis nur noch deiner tanzt.',
  ],
  controls: { joystick: 'Drehen, Lenken', a: null, b: null },
  durationMs: 48_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
