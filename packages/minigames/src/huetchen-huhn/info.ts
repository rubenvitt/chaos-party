import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Hütchen-Huhn (MG-091, CHAOS-103): Ein Huhn versteckt Eier unter Töpfen und mischt sie. Kniff: Ein
 * Ei ist aus Gold, eines ist faul, und wer sich einen Topf teilt, teilt auch die Punkte.
 */
export const HUETCHEN_HUHN_INFO: MinigameInfo = {
  id: 'huetchen-huhn',
  category: 'hybrid',
  title: 'Hütchen-Huhn',
  tagline: 'Dieses Huhn hat früher auf dem Jahrmarkt gearbeitet.',
  instructions: [
    'Merk dir das goldene Ei und lauf nach dem Mischen zum Topf.',
    'Steht ihr zu mehreren am selben Topf, teilt ihr die Beute.',
    'Pass auf, unter einem Topf liegt ein faules Ei. Das stinkt!',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 46_200,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
