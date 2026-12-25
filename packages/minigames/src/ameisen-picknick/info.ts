import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Ameisen-Picknick (MG-183, CHAOS-112): Ameisen schleppen das Picknick davon. Kniff: Was man
 * rettet, darf man zurücklegen oder selbst aufessen. Naschen geht schneller, fehlt aber am Ende.
 */
export const AMEISEN_PICKNICK_INFO: MinigameInfo = {
  id: 'ameisen-picknick',
  category: 'hybrid',
  title: 'Ameisen-Picknick',
  tagline: 'Die Ameisen haben auch Hunger.',
  instructions: [
    'Puste Ameisen mit A weg, dann lassen sie das Essen fallen.',
    'Trag es zurück auf die Decke oder nasch es mit B selbst.',
    'Bleibt am Ende genug übrig, bekommt ihr alle mehr Münzen.',
  ],
  controls: { joystick: 'Laufen', a: 'Pusten', b: 'Naschen' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
