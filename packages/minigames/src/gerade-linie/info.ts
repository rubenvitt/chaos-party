import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Gerade Linie (MG-148, CHAOS-108): Jeder zieht auf dem eigenen Kuchenblech eine Spur aus
 * Zuckerguss nach. Kniff: Die Spur zittert und wird mit jedem Blech schmaler, und wer daneben
 * kleckert, klebt kurz fest.
 */
export const GERADE_LINIE_INFO: MinigameInfo = {
  id: 'gerade-linie',
  category: 'arcade',
  title: 'Gerade Linie',
  tagline: 'Mit Zuckerguss wird alles gut. Außer daneben.',
  instructions: [
    'Zieh deinen Zuckerguss mit dem Stick genau die Spur entlang.',
    'Die Spur zittert und wird immer schmaler. Fahr lieber ruhig.',
    'Kleckerst du daneben, klebst du an der Stelle kurz fest.',
  ],
  controls: { joystick: 'Spur ziehen', a: null, b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
