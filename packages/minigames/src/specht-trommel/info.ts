import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Specht-Trommel (MG-031, CHAOS-97): Der Specht klopft eine Phrase vor, alle klopfen sie vier
 * Schläge später nach. Kniff: Zwei Arten Schlag (A einfach, B doppelt), und wer sich vertut,
 * steht kurz im Holzsplitter-Regen. Jede dritte Phrase ist golden.
 */
export const SPECHT_TROMMEL_INFO: MinigameInfo = {
  id: 'specht-trommel',
  category: 'arcade',
  title: 'Specht-Trommel',
  tagline: 'Der Specht klopft vor. Und ihr hoffentlich genauso nach.',
  instructions: [
    'Hör gut zu und klopf es nach. A klopft einmal, B gleich doppelt.',
    'Ohne Fehler gibt es extra, und goldene Runden zählen vierfach.',
    'Vertust du dich, fliegen Splitter und du musst kurz aussetzen.',
  ],
  controls: { joystick: null, a: 'Einmal', b: 'Doppelt' },
  durationMs: 42_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
