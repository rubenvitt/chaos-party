import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schere, Stein, Socke (MG-113, CHAOS-105): Geheim werfen, bis nur noch einer steht. Kniff: Die Socke
 * schlägt alles, aber nur allein, und hängt danach für alle sichtbar auf der Leine.
 */
export const SCHERE_STEIN_SOCKE_INFO: MinigameInfo = {
  id: 'schere-stein-socke',
  category: 'hybrid',
  title: 'Schere, Stein, Socke',
  tagline: 'Wirf dein Zeichen. Wann ist die Socke dran?',
  instructions: [
    'Wähl heimlich dein Zeichen mit dem Stick und wirf es mit A.',
    'Bist du die einzige Socke, schlägst du alle auf einmal.',
    'Deine Socke hängt danach auf der Leine. Bleib als Letzter übrig!',
  ],
  controls: { joystick: 'Zeichen zeigen', a: 'Werfen', b: null },
  durationMs: 53_100,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'bluff-geheime-wahl',
  secretChoice: true,
  ipadZone: true,
};
