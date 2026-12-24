import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schlangen-Seilspringen (MG-034, CHAOS-97): Eine lange Schlange schwingt als Springseil unter
 * allen durch. Kniff: Sie wird schneller und zögert manchmal oben. Wer auf die Finte
 * hereinfällt, landet genau auf ihr.
 */
export const SCHLANGEN_SEILSPRINGEN_INFO: MinigameInfo = {
  id: 'schlangen-seilspringen',
  category: 'arcade',
  title: 'Schlangen-Seilspringen',
  tagline: 'Hüpf über die Schlange. Sie findet das sehr lustig.',
  instructions: [
    'A springt, wenn die Schlange unter dir durchschwingt.',
    'Geschafft 1 Punkt, genau 2.',
    'Zögert sie oben, ist das eine Finte: durchschaut 3 mehr!',
  ],
  controls: { joystick: null, a: 'Springen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
