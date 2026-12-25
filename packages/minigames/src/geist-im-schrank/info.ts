import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Geist im Schrank (MG-163, CHAOS-110): ein unsichtbarer Geist gegen Taschenlampen. Kniff: Er
 * verrät sich nur durch einen kalten Hauch, und jedes „Buh“ macht ihn kurz sichtbar.
 */
export const GEIST_IM_SCHRANK_INFO: MinigameInfo = {
  id: 'geist-im-schrank',
  category: 'hybrid',
  title: 'Geist im Schrank',
  tagline: 'Irgendwo hier spukt es. Nur wo?',
  instructions: [
    'Als Geist sieht dich keiner. Schleich dich an und ruf mit A Buh.',
    'Sonst leuchte dorthin, wo der kalte Hauch aufsteigt.',
    'Mit A blitzt deine Lampe rundum, danach ist sie kurz aus.',
  ],
  controls: { joystick: 'Laufen', a: 'Buh, Blitz', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'einer-gegen-alle',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '1v3', assignment: 'random', withThree: true, withTwo: true },
};
