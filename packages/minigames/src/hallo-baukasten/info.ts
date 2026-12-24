import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Muster-Minispiel des Baukastens (CHAOS-83, ADR-021): zeigt, wie ein Spiel den Unterbau nutzt.
 * Nicht in der Rotation – eine Vorlage zum Lesen, keine Spielidee zum Kopieren (README §5.5).
 */
export const HALLO_BAUKASTEN_INFO: MinigameInfo = {
  id: 'hallo-baukasten',
  category: 'arcade',
  title: 'Hallo Baukasten',
  tagline: 'Fangt am Teich die Glühwürmchen, bevor sie wegfliegen!',
  instructions: [
    'Stell dich in den Lichtkreis, dann landet dein Glühwürmchen.',
    'Wenn es dämmert, kommen sie schneller.',
    'Ist der Weg zu weit, hechte mit A hinterher.',
  ],
  controls: { joystick: 'Laufen', a: 'Hechten', b: null },
  durationMs: 20_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Glühwürmchen',
};
