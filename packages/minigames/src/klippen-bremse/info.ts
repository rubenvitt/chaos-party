import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Klippen-Bremse (MG-107, CHAOS-104): Aufziehautos rasen auf die Tischkante zu. Kniff: Wer
 * steht, der steht, nachrollen gibt es nicht. Butter und Krümel liegen in jedem Lauf woanders.
 */
export const KLIPPEN_BREMSE_INFO: MinigameInfo = {
  id: 'klippen-bremse',
  category: 'arcade',
  title: 'Klippen-Bremse',
  tagline: 'Hinter der Tischkante wartet der Hund. Und der hat Hunger.',
  instructions: [
    'Dein Aufziehauto saust auf die Tischkante zu.',
    'Halt A zum Bremsen und komm knapp davor zum Stehen.',
    'Auf Butter rutschst du. Wer runterfällt, geht leer aus.',
  ],
  controls: { joystick: null, a: 'Bremsen', b: null },
  durationMs: 42_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zocken',
  ipadZone: true,
};
