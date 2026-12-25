import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wurm-Fütterung (MG-189, CHAOS-112): Ein Riesenwurm will gefüttert werden, bevor er die Insel
 * anknabbert. Kniff: Wer drei Früchte hamstert, bekommt viel mehr Punkte, in der Zeit wird der Wurm
 * aber hungriger.
 */
export const WURM_FUETTERUNG_INFO: MinigameInfo = {
  id: 'wurm-fuetterung',
  category: 'hybrid',
  title: 'Wurm-Fütterung',
  tagline: 'Er ist nur ein bisschen hungrig.',
  instructions: [
    'Sammle die Frucht, auf die der Riesenwurm gerade Lust hat.',
    'Wirf sie ihm mit A zu. Drei auf einmal bringen am meisten.',
    'Lasst ihn nicht zu lange warten, sonst frisst er die Insel!',
  ],
  controls: { joystick: 'Laufen', a: 'Füttern', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
