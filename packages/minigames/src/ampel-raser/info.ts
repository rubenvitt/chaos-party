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
    'A halten: Gas. Loslassen: bremsen. Zuerst im Ziel gewinnt.',
    'Gelb blinkt: Turbo! Aber keiner weiß, wie lange es dauert.',
    'Wer bei Rot noch rollt, wird geblitzt und muss zurück.',
  ],
  controls: { joystick: null, a: 'Gas', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Meter',
  family: 'reflex-reaktion',
  ipadZone: true,
};
