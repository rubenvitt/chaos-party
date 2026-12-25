import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Arche zimmern (MG-181, CHAOS-112): Lecks im Boot zunageln, bevor es vollläuft. Kniff: Kleine
 * Lecks bringen schnelle Punkte, durch die großen läuft das Wasser.
 */
export const ARCHE_ZIMMERN_INFO: MinigameInfo = {
  id: 'arche-zimmern',
  category: 'hybrid',
  title: 'Arche zimmern',
  tagline: 'Wer hat dieses Boot eigentlich gebaut?',
  instructions: [
    'Lauf zu einem Leck und hämmere es mit A zu.',
    'Kleine Lecks bringen dir schnell Punkte.',
    'Durch die großen läuft euer Boot voll. Haltet es trocken!',
  ],
  controls: { joystick: 'Laufen', a: 'Hämmern', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
