import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Frosch-Chor (MG-032, CHAOS-97): Wellen laufen von der Teichmitte zu allen Seerosen; erreicht
 * eine deine, quakst du. Breite goldene Wellen hält man aus. Kniff: Von allen, die den
 * Schlusston genau treffen, bekommt die hinterste Person das Solo (nächste Phrase ×3).
 */
export const FROSCH_CHOR_INFO: MinigameInfo = {
  id: 'frosch-chor',
  category: 'arcade',
  title: 'Frosch-Chor',
  tagline: 'Quak im Takt der Wellen und sing dich ins Solo!',
  instructions: [
    'Drück A, wenn die Welle deine Seerose erreicht: Quak!',
    'Goldene Welle: A halten, bis die zweite Welle ankommt.',
    'Schlusston genau? Wer hinten liegt, singt dann das Solo: ×3!',
  ],
  controls: { joystick: null, a: 'Quaken', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
