import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Fassläufer (MG-210, CHAOS-102): auf Regentonnen den Bach hinunter. Kniff: Die Tonne wird von
 * allein immer schneller, Laufen bremst sie. Je knapper der Sprung, desto mehr Schwung bleibt.
 */
export const FASSLAEUFER_INFO: MinigameInfo = {
  id: 'fasslaeufer',
  category: 'physics',
  title: 'Fassläufer',
  tagline: 'Die Tonne rollt. Ob du mitrollst, ist deine Sache.',
  instructions: [
    'Deine Tonne rollt immer schneller. Tipp A und lauf dagegen an.',
    'Leuchtet die nächste Tonne grün, springst du mit A hinüber.',
    'Springst du richtig knapp, nimmst du deinen Schwung mit.',
  ],
  controls: { joystick: null, a: 'Lauf & Sprung', b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'rennen-parcours',
  ipadZone: true,
};
