import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Spinnennetz (MG-126, CHAOS-106): Alle krabbeln als Spinnen durch ein Astgewirr und spannen Fäden
 * von Zweig zu Zweig. Kniff: Fliegen bleiben am ersten Faden auf ihrem Weg hängen, und jeder neue
 * Faden schneidet fremde durch, die er kreuzt.
 */
export const SPINNENNETZ_INFO: MinigameInfo = {
  id: 'spinnennetz',
  category: 'arcade',
  title: 'Spinnennetz',
  tagline: 'Spann Fäden und fang die meisten Fliegen!',
  instructions: [
    'Drück A an einem Knoten, krabbel weiter und drück wieder A.',
    'Dann hängt dein Faden. Fliegen bleiben am ersten Faden kleben.',
    'Kreuzt du fremde Fäden, reißen sie. Hummeln zählen dreifach!',
  ],
  controls: { joystick: 'Krabbeln', a: 'Faden', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Fliegen',
  family: 'revier-malen',
  ipadZone: true,
};
