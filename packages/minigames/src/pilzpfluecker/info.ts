import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pilzpflücker (MG-003, CHAOS-94): Pilze wachsen im Moos und zählen immer mehr, bis sie platzen.
 * Kniff: Ein Tritt gegen einen Fliegenpilz zündet eine Sporenwolke; wer drinsteht, niest.
 */
export const PILZPFLUECKER_INFO: MinigameInfo = {
  id: 'pilzpfluecker',
  category: 'arcade',
  title: 'Pilzpflücker',
  tagline: 'Pflück die Pilze groß, aber bevor sie platzen!',
  instructions: [
    'Pilze wachsen: klein 1, mittel 3, groß 10. Dann platzen sie!',
    'A pflückt den Pilz neben dir. Daneben greifen kostet Zeit.',
    'A am Fliegenpilz zündet eine Niesewolke. Lauf weg!',
  ],
  controls: { joystick: 'Laufen', a: 'Pflücken', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fangen-sammeln',
  ipadZone: true,
};
