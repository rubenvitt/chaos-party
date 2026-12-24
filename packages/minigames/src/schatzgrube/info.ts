import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schatzgrube (MG-102, CHAOS-104): Alle graben nebeneinander nach Schätzen, das Grundwasser steigt
 * für alle gleich. Kniff: Der Rückweg kostet Zeit, und der Maulwurf beklaut immer die tiefste Grube.
 */
export const SCHATZGRUBE_INFO: MinigameInfo = {
  id: 'schatzgrube',
  category: 'hybrid',
  title: 'Schatzgrube',
  tagline: 'Das Beste liegt ganz unten. Das Wasser leider auch.',
  instructions: [
    'Mit A gräbst du tiefer, und jede Schicht ist mehr wert.',
    'Mit B kletterst du raus. Erst oben gehört der Schatz dir.',
    'Das Wasser steigt, und ein Maulwurf beklaut die Tiefsten.',
  ],
  controls: { joystick: null, a: 'Graben', b: 'Rausklettern' },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Münzen',
  family: 'zocken',
  ipadZone: true,
};
