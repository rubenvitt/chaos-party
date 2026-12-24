import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Grillmeister (MG-103, CHAOS-104): Alle holen sich Würstchen vom selben Riesengrill. Kniff: Je
 * länger eins liegt, desto mehr ist es wert, aber dann will es jeder, und schwarz zählt es nichts.
 */
export const GRILLMEISTER_INFO: MinigameInfo = {
  id: 'grillmeister',
  category: 'hybrid',
  title: 'Grillmeister',
  tagline: 'Außen knusprig, innen saftig, und plötzlich ist es weg!',
  instructions: [
    'Schnapp dir mit A ein Würstchen und bring es auf deinen Teller.',
    'Je brauner, desto besser. Schwarz verkohlt will es keiner mehr.',
    'Trägt jemand ein schönes? Mit A klaust du es aus der Hand.',
  ],
  controls: { joystick: 'Laufen', a: 'Schnappen', b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zocken',
  ipadZone: true,
};
