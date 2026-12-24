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
    'A halten: Glut anpusten. Nur die Seite unten wird braun.',
    'Blasse Seite unten? Pusten! Goldene Seite? Finger weg!',
    'Zu lange gepustet? Stichflamme! Schwarz kostet.',
  ],
  controls: { joystick: null, a: 'Pusten', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
