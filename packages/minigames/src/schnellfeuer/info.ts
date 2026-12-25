import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schnellfeuer (CHAOS-90, README §7 Nr. 3): eigene Rundenart, keine Nummer im Katalog der
 * ~200 vollen Minispiele. Fünf Mikro-Spiele à 5–8 s am Stück, je mit Bildwort statt Anleitung.
 * Kommt nicht über die Rotation, sondern über den Auslöser in game-core (`rules.rapidFire`).
 */
export const SCHNELLFEUER_INFO: MinigameInfo = {
  id: 'schnellfeuer',
  category: 'arcade',
  title: 'Schnellfeuer!',
  tagline: 'Fünf winzige Spiele am Stück. Bloß nicht blinzeln!',
  instructions: [
    'Gleich kommen fünf winzige Spiele direkt hintereinander.',
    'Vor jedem steht groß ein Wort. Mach einfach, was da steht!',
    'Du musst nicht immer gewinnen, jeder gute Platz bringt Punkte.',
  ],
  // Die Vereinigung aller Mikro-Spiele; je Abschnitt zeigt der Controller nur, was es braucht.
  controls: { joystick: 'Zielen', a: 'Los!', b: null },
  // = `CHAIN_MAX_MS` (`chain.ts`), als Zahl: Steckbriefe laden keinen Code (CHAOS-258).
  durationMs: 46_500,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'mikro',
  minPlayers: 2,
};
