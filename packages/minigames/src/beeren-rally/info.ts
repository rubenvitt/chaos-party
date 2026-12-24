import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Beeren-Rally (MG-006, CHAOS-94): Beeren am Busch pflücken und ans andere Ende ins eigene Nest
 * tragen. Kniff: Ein voller Korb macht langsam, und mit A geworfene Beeren machen den Weg glatt.
 */
export const BEEREN_RALLY_INFO: MinigameInfo = {
  id: 'beeren-rally',
  category: 'arcade',
  title: 'Beeren-Rally',
  tagline: 'Wer hat zuerst 24 Beeren im Nest?',
  instructions: [
    'Füll am Busch deinen Korb. Je voller er ist, desto lahmer du.',
    'Lauf zu deinem Nest und kipp die Beeren mit B hinein.',
    'Wirst du verfolgt? Wirf mit A eine Beere, darauf rutscht man.',
  ],
  controls: { joystick: 'Rennen', a: 'Beere werfen', b: 'Ausleeren' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Beeren',
  family: 'fangen-sammeln',
  ipadZone: true,
};
