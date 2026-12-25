import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Lügen-Kiste (MG-117, CHAOS-105): Jeder kennt nur die eigene Kiste, behauptet etwas und urteilt über
 * eine andere. Kniff: Das Klimpern hören alle, aber es verrät nur manchmal die Wahrheit.
 */
export const LUEGEN_KISTE_INFO: MinigameInfo = {
  id: 'luegen-kiste',
  category: 'hybrid',
  title: 'Lügen-Kiste',
  tagline: 'Liegt da wirklich Gold drin? Schau ihnen in die Augen.',
  instructions: [
    'Schau in deine Kiste und behaupte, was drin ist. Flunkern geht!',
    'Danach urteilst du über eine fremde Kiste. Glaubst du das?',
    'Glaubt man dir dein Gold, gibt es viel. Erwischt kostet Punkte.',
  ],
  controls: { joystick: null, a: 'Gold und ja', b: 'Plunder und nein' },
  durationMs: 59_100,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'bluff-geheime-wahl',
  secretChoice: true,
  ipadZone: true,
};
