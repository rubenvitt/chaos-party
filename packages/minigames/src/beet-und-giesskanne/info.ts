import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Beet und Gießkanne (MG-129, CHAOS-106): Alle pflanzen Blumen in ihrer Farbe und halten sie am
 * Leben. Kniff: Nur gegossene Blumen wachsen, und ein großes zusammenhängendes Beet lockt die
 * Hasen an.
 */
export const BEET_UND_GIESSKANNE_INFO: MinigameInfo = {
  id: 'beet-und-giesskanne',
  category: 'arcade',
  title: 'Beet und Gießkanne',
  tagline: 'Pflanz und gieß, bis dein Beet blüht!',
  instructions: [
    'A pflanzt eine Blume, B gießt alles um dich herum.',
    'Ohne Wasser wächst nichts. Am Teich füllst du die Kanne auf.',
    'Das größte Beet lockt Hasen an. Ist es deins? Dann scheuch sie!',
  ],
  controls: { joystick: 'Laufen', a: 'Pflanzen', b: 'Gießen' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'revier-malen',
  ipadZone: true,
};
