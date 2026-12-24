import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Ameisenstraße (MG-085, CHAOS-102): winzig klein von Fähnchen zu Fähnchen. Kniff: Ameisen nehmen
 * einen mit und sind viel schneller, aber sie laufen nur im Kreis und drehen ab und zu um.
 */
export const AMEISENSTRASSE_INFO: MinigameInfo = {
  id: 'ameisenstrasse',
  category: 'arcade',
  title: 'Ameisenstraße',
  tagline: 'Der Berufsverkehr hat sechs Beine.',
  instructions: [
    'Lauf zum Fähnchen, danach steht schon das nächste bereit.',
    'Auf einer Ameise bist du flott. Lenk zur Seite zum Absteigen.',
    'Ameisen mit Beere bringen dich in den Bau, das kostet Zeit!',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Fähnchen',
  family: 'rennen-parcours',
  ipadZone: true,
};
