import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kletterbaum (MG-084, CHAOS-102): den dicken Baum hinauf, Pause nur auf Ästen. Kniff: Dünne Äste
 * in der Mitte brechen, dicke am Rand kosten Weg. Und das Eichhörnchen räumt gerade sein Lager auf.
 */
export const KLETTERBAUM_INFO: MinigameInfo = {
  id: 'kletterbaum',
  category: 'hybrid',
  title: 'Kletterbaum',
  tagline: 'Oben gibt es Aussicht. Unten gibt es Aua.',
  instructions: [
    'Kletter mit dem Stick und verschnauf auf einem Ast.',
    'Dicke Äste halten ewig, dünne brechen bald unter dir weg.',
    'Prasseln Nüsse, halt dich mit A fest. Wer oben ist, gewinnt!',
  ],
  controls: { joystick: 'Klettern', a: 'Festhalten', b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'rennen-parcours',
  ipadZone: true,
};
