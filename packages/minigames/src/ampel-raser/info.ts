import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Ampel-Raser (MG-043, CHAOS-98): A halten heißt Gas. Bei Rot muss man stehen, sonst geht es
 * zurück. Kniff: Bei Gelb fährt man fast doppelt so schnell, aber Gelb blinkt jedes Mal
 * unterschiedlich lang, und Bremsen braucht Weg.
 */
export const AMPEL_RASER_INFO: MinigameInfo = {
  id: 'ampel-raser',
  category: 'arcade',
  title: 'Ampel-Raser',
  tagline: 'Bei Gelb wird es schnell, bei Rot wird es peinlich.',
  instructions: [
    'Halt A und rase ins Ziel. Zum Bremsen lässt du einfach los.',
    'Bei Gelb hast du Turbo, aber niemand weiß, wie lange noch.',
    'Wer bei Rot noch rollt, wird geblitzt und muss ein Stück zurück.',
  ],
  controls: { joystick: null, a: 'Gas', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Meter',
  family: 'reflex-reaktion',
  ipadZone: true,
};
