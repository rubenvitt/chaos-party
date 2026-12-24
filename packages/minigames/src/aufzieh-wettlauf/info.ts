import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Aufzieh-Wettlauf (MG-090, CHAOS-102, mit dem alten Entwurf „Aufzieh-Takt“ zusammengelegt):
 * Blechspielzeug aufziehen und loslassen. Kniff: Fester aufgezogen kommt weiter, aber die Feder
 * bricht irgendwann, und wo genau, weiß niemand.
 */
export const AUFZIEH_WETTLAUF_INFO: MinigameInfo = {
  id: 'aufzieh-wettlauf',
  category: 'hybrid',
  title: 'Aufzieh-Wettlauf',
  tagline: 'Noch eine Umdrehung. Was soll schon knacken?',
  instructions: [
    'Halt B und zieh dein Blechtier auf, mit A flitzt es los.',
    'Rappelt die Feder, hör lieber auf, sonst bricht sie dir.',
    'Hol genug Schwung für jeden Hügel, sonst rollst du zurück.',
  ],
  controls: { joystick: null, a: 'Loslassen', b: 'Aufziehen' },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'cm',
  family: 'rennen-parcours',
  ipadZone: true,
};
