import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Gewitterwolke (MG-017, CHAOS-95): Sonnenstrahlen einsammeln, während eine Gewitterwolke der
 * Person in Führung folgt. Kniff: Wer getroffen wird, ist aufgeladen und darf den Blitz mit A an
 * die nächste Figur weiterleiten.
 */
export const GEWITTERWOLKE_INFO: MinigameInfo = {
  id: 'gewitterwolke',
  category: 'hybrid',
  title: 'Gewitterwolke',
  tagline: 'Sie verfolgt immer die Führung!',
  instructions: [
    'Sammle Sonnenstrahlen. Die Wolke jagt, wer vorne liegt.',
    'Blitz kostet 3 Punkte, aber jetzt bist du aufgeladen!',
    'A = Blitz an die nächste Figur weitergeben: klaut ihr 3.',
  ],
  controls: { joystick: 'Laufen', a: 'Blitz weiter', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'ausweichen-ueberleben',
  ipadZone: true,
};
