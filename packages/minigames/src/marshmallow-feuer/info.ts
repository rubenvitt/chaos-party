import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Marshmallow-Feuer (MG-054, CHAOS-99): Der Marshmallow dreht sich über der Glut, A halten pustet sie an. Kniff: Jede
 * Seite bräunt für sich. Gepustet wird nur, wenn eine blasse Seite unten ist.
 */
export const MARSHMALLOW_FEUER_INFO: MinigameInfo = {
  id: 'marshmallow-feuer',
  category: 'arcade',
  title: 'Marshmallow-Feuer',
  tagline: 'Goldbraun, nicht Grillkohle!',
  instructions: [
    'Halt A, um in die Glut zu pusten. Braun wird nur, was unten ist.',
    'Puste bei blassen Seiten. Ist eine golden, lass die Finger weg.',
    'Übertreib es nicht, sonst gibt es eine Stichflamme und Kohle.',
  ],
  controls: { joystick: null, a: 'Pusten', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
