import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pausenbrot-Fabrik (MG-151, CHAOS-109): Zutaten aus gemeinsamen Kisten holen und am eigenen
 * Tresen stapeln. Kniff: Zutaten fliegen auch, B wirft sie quer durch die Küche. Trifft das
 * Falsche einen fremden Tresen, rutscht dort die oberste Lage vom Brot.
 */
export const PAUSENBROT_FABRIK_INFO: MinigameInfo = {
  id: 'pausenbrot-fabrik',
  category: 'hybrid',
  title: 'Pausenbrot-Fabrik',
  tagline: 'Heute gibt es Flugkäse mit alles.',
  instructions: [
    'Belege dein Brot genau so, wie es auf deiner Karte steht.',
    'Mit A nimmst du eine Zutat, mit B wirfst du sie zum Tresen.',
    'Landet etwas Falsches auf einem Brot, rutscht eine Lage weg.',
  ],
  controls: { joystick: 'Laufen', a: 'Zutat nehmen', b: 'Werfen' },
  durationMs: 55_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
