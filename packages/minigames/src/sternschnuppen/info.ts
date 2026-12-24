import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Sternschnuppen (MG-010, CHAOS-94): Sternschnuppen schlagen ein und hüpfen als Funken weiter.
 * Kniff: Unter dem Einschlag versengt man sich, aber je früher man einen Funken fängt, desto
 * mehr zählt er. Nur der Stick, dafür viel Bewegung.
 */
export const STERNSCHNUPPEN_INFO: MinigameInfo = {
  id: 'sternschnuppen',
  category: 'arcade',
  title: 'Sternschnuppen',
  tagline: 'Fang die Funken, bevor sie verglühen!',
  instructions: [
    'Schatten zeigen, wo ein Stern einschlägt. Steh nicht drunter!',
    'Danach hüpfen Funken weiter. Lauf hin, wo sie landen.',
    'Erster Hüpfer 3 Punkte, dann 2, dann 1.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 30_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
