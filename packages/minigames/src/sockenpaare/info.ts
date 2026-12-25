import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Sockenpaare (MG-154, CHAOS-109): Waschmaschine Wumms aus Sockenregen hat alles durcheinander
 * gespuckt. Wer eine Socke hält, sucht die zweite mit genau demselben Muster. Kniff: Hat jemand
 * anderes sie in der Hand, darf man sie wegschnappen. Und Wumms schleudert weiter.
 */
export const SOCKENPAARE_INFO: MinigameInfo = {
  id: 'sockenpaare',
  category: 'hybrid',
  title: 'Sockenpaare',
  tagline: 'Wumms hat wieder alles verdreht.',
  instructions: [
    'Heb mit A eine Socke auf und such ihren Zwilling.',
    'Hält ihn jemand anderes, schnapp ihn dir einfach mit A.',
    'Greifst du daneben, sind beide weg. Mit B legst du deine ab.',
  ],
  controls: { joystick: 'Laufen', a: 'Greifen', b: 'Ablegen' },
  durationMs: 55_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
