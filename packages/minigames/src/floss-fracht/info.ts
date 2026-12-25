import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Floß-Fracht (MG-215, CHAOS-105): Jeder belädt geheim seine Ecke, das Floß trägt nur wenige Steine. Kniff:
 * Alle sehen, welche Ecke die nächste Welle drückt, und nur der Hafen macht Fracht sicher.
 */
export const FLOSS_FRACHT_INFO: MinigameInfo = {
  id: 'floss-fracht',
  category: 'hybrid',
  title: 'Floß-Fracht',
  tagline: 'Steine zählen viel. Aber wie schief liegt das Floß?',
  instructions: [
    'Lade mit A einen schweren Stein oder mit B eine leichte Feder.',
    'Ist das Floß zu schwer, verliert die schwerste Ecke ihre Fracht.',
    'Achte auf die Welle! Im Hafen ist deine Fracht sicher.',
  ],
  controls: { joystick: null, a: 'Stein laden', b: 'Feder laden' },
  durationMs: 54_300,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'bluff-geheime-wahl',
  secretChoice: true,
  ipadZone: true,
};
