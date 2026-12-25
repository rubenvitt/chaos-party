import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Fehlerbild (MG-144, CHAOS-108): Zwei fast gleiche Waldbilder, jeder sucht mit seiner Lupe nach
 * den Unterschieden und stempelt sie heimlich ab. Kniff: Beide Bilder schaukeln, jedes in seinem
 * eigenen Takt.
 */
export const FEHLERBILD_INFO: MinigameInfo = {
  id: 'fehlerbild',
  category: 'hybrid',
  title: 'Fehlerbild',
  tagline: 'Rechts stimmt etwas nicht. Links aber vielleicht auch.',
  instructions: [
    'Vergleich die beiden Bilder. Mit A rückt deine Lupe weiter.',
    'Sieht etwas anders aus, stempelst du es mit B.',
    'Du hast nur wenige Stempel, und jeder falsche kostet dich etwas.',
  ],
  controls: { joystick: null, a: 'Weiter', b: 'Stempeln' },
  durationMs: 54_450,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
