import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Seifenkisten-Hang (MG-133, CHAOS-107): Rennen den Berg hinunter, die Kisten rollen von allein.
 * Kniff: Jeder Aufprall schiebt den Strohballen weiter und bremst, die Strecke sieht für den
 * Nächsten also anders aus. Über Schanzen springt man über alles hinweg.
 */
export const SEIFENKISTEN_HANG_INFO: MinigameInfo = {
  id: 'seifenkisten-hang',
  category: 'physics',
  title: 'Seifenkisten-Hang',
  tagline: 'Bremsen hat hier keiner eingebaut.',
  instructions: [
    'Deine Kiste rollt von allein bergab, du lenkst nur.',
    'Strohballen bremsen dich und rutschen anderen vor die Räder.',
    'Triff die Schanzen, dann fliegst du über alles drüber.',
  ],
  controls: { joystick: 'Lenken', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
