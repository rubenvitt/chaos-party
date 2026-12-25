import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wo knackt es? (MG-146, CHAOS-108): Irgendwo im Wald knackt es, und eine Welle lässt der Reihe
 * nach die Farne zucken. Alle suchen die Stelle, an der sie begann. Kniff: Ein Echo legt eine
 * falsche Spur.
 */
export const WO_KNACKT_ES_INFO: MinigameInfo = {
  id: 'wo-knackt-es',
  category: 'hybrid',
  title: 'Wo knackt es?',
  tagline: 'Da war doch was. Oder war das nur das Echo?',
  instructions: [
    'Irgendwo knackt ein Ast, und die Farne ringsum zucken.',
    'Schieb deine Lampe dorthin, wo die Welle angefangen hat.',
    'Fall nicht auf das Echo herein. Es kommt später und schwächer.',
  ],
  controls: { joystick: 'Lampe schieben', a: null, b: null },
  durationMs: 55_750,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
