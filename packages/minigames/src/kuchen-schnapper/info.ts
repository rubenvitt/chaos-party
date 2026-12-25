import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kuchen-Schnapper (MG-214, CHAOS-105): Teilen oder schnappen, zehn Torten lang. Kniff: Sahne im
 * Gesicht zeigt allen, wer zuletzt gierig war, und halbiert den nächsten Griff.
 */
export const KUCHEN_SCHNAPPER_INFO: MinigameInfo = {
  id: 'kuchen-schnapper',
  category: 'hybrid',
  title: 'Kuchen-Schnapper',
  tagline: 'Teilst du brav oder schnappst du dir alles?',
  instructions: [
    'Drück A und teil die Torte oder drück B und schnapp sie dir.',
    'Schnappst du allein, hast du alles. Zu zweit fällt sie runter.',
    'Wer geschnappt hat, trägt Sahne im Gesicht. Trau ihm nicht!',
  ],
  controls: { joystick: null, a: 'Teilen', b: 'Schnappen' },
  durationMs: 47_400,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Stücke',
  family: 'bluff-geheime-wahl',
  secretChoice: true,
  ipadZone: true,
};
