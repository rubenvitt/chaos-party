import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Zähneputz-Wette (MG-057, CHAOS-99): Ein Riesengebiss blitzblank schrubben, geputzt wird durch Bewegung. Kniff:
 * Karies-Monster hüpfen auf saubere Zähne und machen sie wieder schmutzig. Wegputzen bringt Punkte.
 */
export const ZAEHNEPUTZ_WETTE_INFO: MinigameInfo = {
  id: 'zaehneputz-wette',
  category: 'arcade',
  title: 'Zähneputz-Wette',
  tagline: 'Schrubb, schrubb! Und wer hat hier Kekse gegessen?',
  instructions: [
    'Lenk die Bürste auf einen Zahn und rubbel hin und her.',
    'Je mehr Schmutz du löst, desto besser. Blitzblank gibt extra.',
    'Stups die Karies-Monster weg, sonst schmieren sie alles voll.',
  ],
  controls: { joystick: 'Bürsten', a: null, b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
