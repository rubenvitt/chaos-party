import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Einkaufswagen (MG-132, CHAOS-107): zu Fuß schieben, mit A aufspringen und rollen. Kniff: Rollend
 * ist man viel schneller, kann aber kaum lenken und wird langsamer. Um die Ecke geht es nur zu
 * Fuß; wer ein Regal trifft, verliert Ware.
 */
export const EINKAUFSWAGEN_INFO: MinigameInfo = {
  id: 'einkaufswagen',
  category: 'physics',
  title: 'Einkaufswagen',
  tagline: 'Anlauf nehmen, aufspringen, festhalten!',
  instructions: [
    'Lade Ware in deinen Wagen und schieb sie an eine Kasse.',
    'Mit A springst du auf und saust los, lenkst dann aber kaum.',
    'Triffst du dabei ein Regal, fällt dir etwas aus dem Wagen.',
  ],
  controls: { joystick: 'Schieben', a: 'Auf und ab', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
