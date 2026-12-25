import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schubkarre (MG-135, CHAOS-107): Kürbisse aufladen und zum Marktwagen in der Mitte bringen.
 * Kniff: Jeder Kürbis macht die Karre schwerer und wackliger; sie kippt zu der Seite, in die man
 * lenkt. Eine große Fuhre zählt viel mehr als mehrere kleine.
 */
export const SCHUBKARRE_INFO: MinigameInfo = {
  id: 'schubkarre',
  category: 'physics',
  title: 'Schubkarre',
  tagline: 'Einer passt noch drauf. Bestimmt.',
  instructions: [
    'Lade Kürbisse auf und bring sie zum Marktwagen in der Mitte.',
    'Eine volle Fuhre zählt viel mehr als lauter kleine.',
    'Lenkst du beladen zu scharf, kippt alles auf die Wiese.',
  ],
  controls: { joystick: 'Schieben', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
