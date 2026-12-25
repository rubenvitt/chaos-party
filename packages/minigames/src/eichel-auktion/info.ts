import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Eichel-Auktion (MG-114, CHAOS-105): Geheime Gebote aus einem knappen Vorrat, alle zahlen. Kniff:
 * Bieten zwei gleich hoch, bekommt keiner etwas und der Schatz wächst für die nächste Runde.
 */
export const EICHEL_AUKTION_INFO: MinigameInfo = {
  id: 'eichel-auktion',
  category: 'hybrid',
  title: 'Eichel-Auktion',
  tagline: 'Biete heimlich. Wie viel ist dir der Schatz wert?',
  instructions: [
    'Biete heimlich Eicheln für den Schatz. Bezahlen musst du immer.',
    'Das höchste Gebot gewinnt. Bei Gleichstand wächst der Schatz.',
    'Geh sparsam mit deinen Eicheln um, du bekommst keine neuen.',
  ],
  controls: { joystick: 'Gebot zeigen', a: 'Bieten', b: null },
  durationMs: 56_600,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Beeren',
  family: 'bluff-geheime-wahl',
  secretChoice: true,
  ipadZone: true,
};
