import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Laternen-Lichter (MG-127, CHAOS-106): Nachts im Garten zünden alle Laternen in ihrer Farbe an.
 * Kniff: Jede brennende Laterne bringt laufend Punkte, aber nach einer Weile kommen Motten. Wer
 * seine Laternen nicht nachstellt, verliert sie.
 */
export const LATERNEN_LICHTER_INFO: MinigameInfo = {
  id: 'laternen-lichter',
  category: 'arcade',
  title: 'Laternen-Lichter',
  tagline: 'Lass die Nacht in deiner Farbe leuchten!',
  instructions: [
    'Mit A zündest du Laternen an. Solang sie brennen, punktest du.',
    'Fremde Laternen pustest du mit A aus, danach sind sie frei.',
    'Flackert deine? Stell sie mit A nach, sonst kommen die Motten!',
  ],
  controls: { joystick: 'Laufen', a: 'Zünden, pusten', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'revier-malen',
  ipadZone: true,
};
