import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kirschbaum-Rütteln (MG-201, CHAOS-94): am eigenen Ast rütteln, dann kullern die Kirschen den
 * Hang hinunter in die Schüsseln. Kniff: Sie prallen an Wurzeln ab und landen auch bei anderen,
 * und eine volle, schief gehaltene Schüssel kippt. Eigene kleine Kugelbahn, kein Havok.
 */
export const KIRSCHBAUM_RUETTELN_INFO: MinigameInfo = {
  id: 'kirschbaum-ruetteln',
  category: 'physics',
  title: 'Kirschbaum-Rütteln',
  tagline: 'Rüttel am Ast und halt deine Schüssel gerade!',
  instructions: [
    'Rüttel mit A an deinem Ast, dann kullern reife Kirschen los.',
    'Halt B, um die Schüssel breit zu machen. So fängst du viel mehr.',
    'Dabei kippt sie langsam. Lass los, bevor alles rausschwappt!',
  ],
  controls: { joystick: null, a: 'Rütteln', b: 'Breit fangen' },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Kirschen',
  family: 'fangen-sammeln',
  ipadZone: true,
};
