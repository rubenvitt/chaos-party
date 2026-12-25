import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Ballon am Seil (MG-186, CHAOS-112): Alle halten denselben Heißluftballon an Seilen. Kniff: Die
 * Sterne hängen außen bei den Einzelnen, die gemeinsame Zeit zählt nur in der Mitte, und wer zu
 * lange zieht, dem rutscht das Seil durch.
 */
export const BALLON_SEILE_INFO: MinigameInfo = {
  id: 'ballon-seile',
  category: 'hybrid',
  title: 'Ballon am Seil',
  tagline: 'Bitte nicht alle gleichzeitig ziehen!',
  instructions: [
    'Halte A, um den Ballon an deinem Seil zu dir zu ziehen.',
    'Vor dir schwebt dein Zeichen. Hol es mit dem Ballon!',
    'Alle gewinnen, wenn er lange ruhig über dem Kreis schwebt.',
  ],
  controls: { joystick: null, a: 'Ziehen', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
