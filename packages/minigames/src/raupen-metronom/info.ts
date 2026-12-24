import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Raupen-Metronom (MG-036, CHAOS-97): Jede Raupe klettert an ihrem Stängel im Takt von Blatt zu
 * Blatt, links mit A, rechts mit B. Kniff: Mitten im Spiel wird es Nacht. Die Blätter sind nicht
 * mehr zu sehen, nur die Töne (und ein Zucken der Fühler) verraten die Seite.
 */
export const RAUPEN_METRONOM_INFO: MinigameInfo = {
  id: 'raupen-metronom',
  category: 'arcade',
  title: 'Raupen-Metronom',
  tagline: 'Links, rechts, Blatt für Blatt. Und dann im Dunkeln!',
  instructions: [
    'Drück im Takt die Seite, auf der dein nächstes Blatt wächst.',
    'Hör hin! Tief heißt links, hoch heißt rechts. Sonst rutschst du.',
    'Nachts hilft nur noch Hören. Wer zuerst ganz oben ist, gewinnt.',
  ],
  controls: { joystick: null, a: 'Links', b: 'Rechts' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Blätter',
  family: 'timing-rhythmus',
  ipadZone: true,
};
