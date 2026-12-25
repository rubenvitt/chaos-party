import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Fundbüro (MG-158, CHAOS-109): Die Kundschaft hat etwas verloren und erinnert sich nur an ein
 * Merkmal. Kniff: B fragt nach, das nächste Merkmal kommt, aber das Trinkgeld schrumpft. Auf gut
 * Glück greifen oder sichergehen? Dazu räumt der Hausmeister ständig um.
 */
export const FUNDBUERO_INFO: MinigameInfo = {
  id: 'fundbuero',
  category: 'hybrid',
  title: 'Fundbüro',
  tagline: 'Es war rund. Oder blau. Oder ein Hut.',
  instructions: [
    'Such im Regal, was deine Kundin verloren hat, und nimm es mit A.',
    'Weißt du zu wenig, frag mit B nach. Dann gibt es weniger.',
    'Greifst du falsch, wird sie sauer und du musst kurz warten.',
  ],
  controls: { joystick: 'Hand bewegen', a: 'Nehmen', b: 'Nachfragen' },
  durationMs: 55_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
