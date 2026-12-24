import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schaumschläger (MG-056, CHAOS-99): Mit Stick-Kreisen Schaum schlagen, bis die Köchin mit dem Löffel kommt. Kniff:
 * Zu hoher Schaum kippt in die Nachbarschüssel und zählt dort, wenn er sie nicht auch umwirft.
 */
export const SCHAUMSCHLAEGER_INFO: MinigameInfo = {
  id: 'schaumschlaeger',
  category: 'arcade',
  title: 'Schaumschläger',
  tagline: 'Hoch hinaus, aber bitte nicht zu den Nachbarn!',
  instructions: [
    'Stick im Kreis: Schaum steigt. Pause: Er sackt langsam ab.',
    'Klingelt es, zählt gleich die Höhe. Ab 85: 6 extra.',
    'Über 100 kippt er nach rechts in die nächste Schüssel!',
  ],
  controls: { joystick: 'Schlagen', a: null, b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Löffel',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
