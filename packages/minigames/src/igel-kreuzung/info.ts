import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Igel-Kreuzung (MG-014, CHAOS-95): Igel rollen auf fünf Wegen durchs Laub, manche mit Apfel auf
 * den Stacheln. Kniff: A rollt dich selbst ein. Dann tun Igel nicht weh, und du stößt ihnen die
 * Äpfel ab, aber du kullerst ungesteuert weiter.
 */
export const IGEL_KREUZUNG_INFO: MinigameInfo = {
  id: 'igel-kreuzung',
  category: 'arcade',
  title: 'Igel-Kreuzung',
  tagline: 'Roll dich ein und klau den Igeln die Äpfel!',
  instructions: [
    'Mit A rollst du dich ein und kullerst ungebremst geradeaus.',
    'Kuller in Igel mit Apfel, am besten in mehrere auf einmal!',
    'Komm ihnen nie zu Fuß zu nah. Das piekst und kostet Punkte.',
  ],
  controls: { joystick: 'Laufen', a: 'Einrollen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Äpfel',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
