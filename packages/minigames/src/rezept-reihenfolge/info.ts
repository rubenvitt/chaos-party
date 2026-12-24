import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Rezept-Reihenfolge (MG-098, CHAOS-103): ein Topf, ein Rezept, vier Köche. Die Zutaten fahren auf
 * einem Drehteller vorbei. Kniff: Nur die nächste richtige Zutat zählt, und bei der falschen kocht
 * der Topf über und bekleckert die Nachbarn.
 */
export const REZEPT_REIHENFOLGE_INFO: MinigameInfo = {
  id: 'rezept-reihenfolge',
  category: 'hybrid',
  title: 'Rezept-Reihenfolge',
  tagline: 'Zu viele Köche verderben den Brei. Probieren wir es aus.',
  instructions: [
    'Merk dir das Rezept. Mit A wirfst du die Zutat vor dir hinein.',
    'Punkte gibt es nur, wenn sie im Rezept als Nächstes dran ist.',
    'Ist sie falsch, kocht der Topf über und trifft deine Nachbarn.',
  ],
  controls: { joystick: null, a: 'Hineinwerfen', b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Zutaten',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
