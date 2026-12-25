import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pfeilwirrwarr (MG-147, CHAOS-108): Ein großer Pfeil zeigt, welche Seite des Floßes trocken
 * bleibt, kleine Pfeile lenken ab. Kniff: Rote Pfeile verlangen die Gegenrichtung, und die Wellen
 * kommen immer schneller.
 */
export const PFEILWIRRWARR_INFO: MinigameInfo = {
  id: 'pfeilwirrwarr',
  category: 'arcade',
  title: 'Pfeilwirrwarr',
  tagline: 'Links ist da, wo der Daumen rechts ist. Oder umgekehrt.',
  instructions: [
    'Der große Pfeil zeigt dir, wo es gleich trocken bleibt.',
    'Drück den Stick dorthin, bevor die Welle auf das Floß klatscht.',
    'Ist der Pfeil rot, musst du genau in die andere Richtung.',
  ],
  controls: { joystick: 'Richtung', a: null, b: null },
  durationMs: 49_350,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
