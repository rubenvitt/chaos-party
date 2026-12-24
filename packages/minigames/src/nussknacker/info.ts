import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Nussknacker (MG-110, CHAOS-104): In jeder Schale stecken Steine zwischen den Nüssen, und das
 * Etikett sagt, wie viele. Kniff: Wer rechnet, hört rechtzeitig auf; was verloren geht, kullert zum
 * Letzten.
 */
export const NUSSKNACKER_INFO: MinigameInfo = {
  id: 'nussknacker',
  category: 'hybrid',
  title: 'Nussknacker',
  tagline: 'Knack, knack, knack, au! Der Zahnarzt winkt schon.',
  instructions: [
    'Mit A knackst du Nüsse. Jede weitere ist mehr wert.',
    'Das Etikett verrät, wie viele Steine in der Schale liegen.',
    'Mit B sicherst du alles. Beim zweiten Stein ist es weg!',
  ],
  controls: { joystick: null, a: 'Knacken', b: 'Sichern' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Nüsse',
  family: 'zocken',
  ipadZone: true,
};
