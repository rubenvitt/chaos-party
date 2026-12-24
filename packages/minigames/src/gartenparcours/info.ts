import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Gartenparcours (MG-088, CHAOS-102): Runden durch den Garten, über Schlauch, Hecke und Beet.
 * Kniff: Wer auf einen Rechen tritt, kennt das Ergebnis. Und es werden immer mehr.
 */
export const GARTENPARCOURS_INFO: MinigameInfo = {
  id: 'gartenparcours',
  category: 'arcade',
  title: 'Gartenparcours',
  tagline: 'Mama hat gesagt, wir sollen draußen spielen.',
  instructions: [
    'Renn im Kreis durch den Garten und spring mit A über alles.',
    'Im Beet steckst du fest. Vor der Hecke brauchst du Anlauf.',
    'Tritt bloß nicht auf einen Rechen! Der schlägt sofort zurück.',
  ],
  controls: { joystick: 'Rennen', a: 'Springen', b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'rennen-parcours',
  ipadZone: true,
};
