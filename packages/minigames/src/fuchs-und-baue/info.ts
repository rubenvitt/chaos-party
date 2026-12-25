import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Fuchs und Baue (MG-115, CHAOS-105): Zweimal geheim wählen, erst das Versteck, dann den Tipp für den
 * Fuchs. Kniff: Er gräbt nach Mehrheit, und wer jemanden verrät, bekommt dessen Möhren.
 */
export const FUCHS_UND_BAUE_INFO: MinigameInfo = {
  id: 'fuchs-und-baue',
  category: 'hybrid',
  title: 'Fuchs und Baue',
  tagline: 'Versteck dich gut und verrate die anderen!',
  instructions: [
    'Versteck dich heimlich in einem Bau mit vielen Möhren.',
    'Danach verrätst du dem Fuchs, wo du die anderen vermutest.',
    'Er gräbt, wo die meisten hinzeigen. Seine Spur zählt mit.',
  ],
  controls: { joystick: 'Bau zeigen', a: 'Festlegen', b: null },
  durationMs: 59_500,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Möhren',
  family: 'bluff-geheime-wahl',
  secretChoice: true,
  ipadZone: true,
};
