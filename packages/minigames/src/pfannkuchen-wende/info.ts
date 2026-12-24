import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pfannkuchen-Wende (MG-015, CHAOS-95): Alle stehen auf einem Pfannkuchen in der Riesenpfanne.
 * Kniff: Beim Wenden im richtigen Moment springen, sonst landet man darunter. Die Pfanne täuscht
 * manchmal nur an und kippt dazwischen, sodass alles rutscht.
 */
export const PFANNKUCHEN_WENDE_INFO: MinigameInfo = {
  id: 'pfannkuchen-wende',
  category: 'physics',
  title: 'Pfannkuchen-Wende',
  tagline: 'Spring, wenn die Pfanne wendet!',
  instructions: [
    'Spring mit A, wenn sich der Ring um den Pfannkuchen schließt.',
    'Je genauer, desto besser. Aber manchmal blufft die Pfanne nur!',
    'Bleib auf dem Pfannkuchen, denn daneben ist es richtig heiß.',
  ],
  controls: { joystick: 'Laufen', a: 'Springen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
