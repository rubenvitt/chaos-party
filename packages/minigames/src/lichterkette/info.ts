import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Lichterkette (MG-217, CHAOS-106): Auf einem Ring aus Glühlampen läuft für jeden ein eigener
 * Lichtpunkt. Kniff: Lampen neben eigenen zählen mehr, aber wer auf eine brennende drückt, hat
 * einen Kurzschluss. B dreht den Lichtpunkt um.
 */
export const LICHTERKETTE_INFO: MinigameInfo = {
  id: 'lichterkette',
  category: 'arcade',
  title: 'Lichterkette',
  tagline: 'Drück im richtigen Moment und knips Lampen an!',
  instructions: [
    'Dein Licht flitzt im Kreis. Drück A auf einer dunklen Lampe.',
    'Je mehr eigene Lampen daneben leuchten, desto mehr Punkte.',
    'Auf brennende drücken gibt einen Kurzschluss. B dreht dich um.',
  ],
  controls: { joystick: null, a: 'Anknipsen', b: 'Umdrehen' },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'revier-malen',
  ipadZone: true,
};
