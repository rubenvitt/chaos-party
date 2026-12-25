import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schnecken-Post (MG-152, CHAOS-109): Post einsammeln und in den Kasten mit demselben Stempel
 * werfen. Kniff: Manche Briefe sind Schnecken. Sie kriechen vor dir weg, zählen dreifach und
 * rutschen dir vom Stapel, wenn du zu lange trödelst.
 */
export const SCHNECKEN_POST_INFO: MinigameInfo = {
  id: 'schnecken-post',
  category: 'hybrid',
  title: 'Schnecken-Post',
  tagline: 'Diese Eilsendung hat Fühler.',
  instructions: [
    'Lauf über die Post und bring sie zum Kasten mit dem Stempel.',
    'Schnecken zählen dreifach, kriechen aber vor dir davon.',
    'Trödelst du mit einer Schnecke, rutscht sie dir vom Stapel.',
  ],
  controls: { joystick: 'Laufen', a: null, b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
