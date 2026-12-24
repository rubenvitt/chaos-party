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
    'Lenken gibt Schwung, bremsen dauert. Es ist eben Eis!',
    'Kegel umrutschen: 1. Andere mit mehr Schwung rammen: 2.',
    'Der goldene Kegel bringt 5. Kurz nach einer Bande sogar 10!',
  ],
  controls: { joystick: 'Rutschen', a: null, b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
