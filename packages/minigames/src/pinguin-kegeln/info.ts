import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Pinguin-Kegeln (MG-025, CHAOS-96): Auf dem Bauch eines Pinguins übers Eis. Schwung gibt es nur
 * durch Anlauf, Banden prallen ab wie beim Billard. Kniff: Nach einem Bandenstoß leuchtet
 * der Pinguin, dann zählt der goldene Kegel doppelt.
 */
export const PINGUIN_KEGELN_INFO: MinigameInfo = {
  id: 'pinguin-kegeln',
  category: 'physics',
  title: 'Pinguin-Kegeln',
  tagline: 'Über die Bande zählt Gold doppelt!',
  instructions: [
    'Nimm Schwung und rutsch die Kegel um. Bremsen dauert auf Eis!',
    'Hast du mehr Schwung als die anderen, rempel sie ruhig an.',
    'Der goldene Kegel lohnt sich, erst recht kurz nach der Bande.',
  ],
  controls: { joystick: 'Rutschen', a: null, b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
