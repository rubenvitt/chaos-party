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
    'Spring mit A, wenn die Schlange unter dir durchschwingt.',
    'Je genauer du springst, desto besser.',
    'Zögert sie oben, will sie dich reinlegen. Spring dann später!',
  ],
  controls: { joystick: null, a: 'Springen', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
