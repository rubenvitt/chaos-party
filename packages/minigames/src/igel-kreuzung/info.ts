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
    'A = einrollen: Du kullerst ungesteuert geradeaus.',
    'Kuller in Igel mit Apfel! Mehrere je Rolle zählen mehr.',
    'Zu Fuß pieksen Igel: 2 Punkte weg und kurz benommen.',
  ],
  controls: { joystick: 'Laufen', a: 'Einrollen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Äpfel',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
