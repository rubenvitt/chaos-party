import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schubkarren-Paar (MG-172, CHAOS-111): zwei Leute steuern eine Karre. Kniff: Jede Person hat nur
 * eine Achse des Sticks, und nach jeder Fuhre wird getauscht.
 */
export const SCHUBKARREN_PAAR_INFO: MinigameInfo = {
  id: 'schubkarren-paar',
  category: 'physics',
  title: 'Schubkarren-Paar',
  tagline: 'Zu zweit an einer Karre, und keiner ist schuld.',
  instructions: [
    'Du steuerst nur links und rechts oder nur vor und zurück.',
    'Holt zusammen Heu und fahrt es in euren Stall.',
    'Nach jeder Fuhre tauscht ihr die Aufgaben.',
  ],
  controls: { joystick: 'Karre steuern', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'zwei-gegen-zwei',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: '2v2', assignment: 'random', withThree: true, withTwo: true },
};
