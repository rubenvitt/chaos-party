import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pizza-Band (MG-155, CHAOS-109): Um den Ofen läuft ein Band mit Pizzen, alle belegen dieselben.
 * Kniff: In jeder Hand liegt ein anderer Belag. Man wirft vor, muss wissen, welche Hand passt,
 * und wer die letzte Zutat trifft, bekommt den Aufschlag.
 */
export const PIZZA_BAND_INFO: MinigameInfo = {
  id: 'pizza-band',
  category: 'arcade',
  title: 'Pizza-Band',
  tagline: 'Rechts Pilze, links Panik.',
  instructions: [
    'Jede Pizza zeigt, welcher Belag ihr noch fehlt.',
    'Mit A wirfst du den Belag links, mit B den Belag rechts.',
    'Wer die Pizza fertig macht, kassiert. Falsches kostet dich.',
  ],
  controls: { joystick: null, a: 'Links werfen', b: 'Rechts werfen' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
