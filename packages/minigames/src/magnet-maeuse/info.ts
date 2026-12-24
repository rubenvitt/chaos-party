import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Magnet-Mäuse (MG-005, CHAOS-94): Robotermäuse sammeln mit ihrem Magneten Schrauben. Kniff: A
 * polt um und stößt alles ab, was in der Nähe ist: fremde Mäuse samt deren Beute, aber auch
 * freie Schrauben. Eigene kleine Fahr-Simulation, darum `physics: false` (kein Havok).
 */
export const MAGNET_MAEUSE_INFO: MinigameInfo = {
  id: 'magnet-maeuse',
  category: 'physics',
  title: 'Magnet-Mäuse',
  tagline: 'Zieh die meisten Schrauben an und klau dir den Rest!',
  instructions: [
    'Fahr zu den Schrauben, dein Magnet zieht sie von allein an.',
    'Mit A stößt du alles ab. Mäuse neben dir verlieren Schrauben!',
    'Am Ende zählt nur, was noch an dir klebt.',
  ],
  controls: { joystick: 'Fahren', a: 'Abstoßen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Schrauben',
  family: 'fangen-sammeln',
  ipadZone: true,
};
