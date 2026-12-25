import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Hühnerleiter (MG-119, CHAOS-105): Wer am weitesten unten allein sitzt, frisst am meisten. Kniff: Eine
 * Sprosse hat jede Runde die alte Henne besetzt, und nur dein letzter Platz zählt.
 */
export const HUEHNERLEITER_INFO: MinigameInfo = {
  id: 'huehnerleiter',
  category: 'hybrid',
  title: 'Hühnerleiter',
  tagline: 'Unten ist das Futter. Sitzt du dort allein?',
  instructions: [
    'Kletter heimlich mit dem Stick hoch oder runter.',
    'Das unterste Huhn, das allein sitzt, bekommt das meiste Futter.',
    'Drängelst du dich, gibt es ein Korn. Bei der Henne gar keins.',
  ],
  controls: { joystick: 'Sprosse wählen', a: null, b: null },
  durationMs: 47_800,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Körner',
  family: 'bluff-geheime-wahl',
  secretChoice: true,
  ipadZone: true,
};
