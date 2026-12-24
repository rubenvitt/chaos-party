import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wer fehlt? (MG-095, CHAOS-103): Eine Tiergruppe sitzt auf der Bühne, der Vorhang fällt, danach
 * fehlt eines. Kniff: Alle anderen haben die Plätze getauscht und Hüte auf, und die Auswahl nennt
 * auch Tiere, die nie dabei waren.
 */
export const WER_FEHLT_INFO: MinigameInfo = {
  id: 'wer-fehlt',
  category: 'arcade',
  title: 'Wer fehlt?',
  tagline: 'Eben saß da doch noch wer. Oder war das der Hut?',
  instructions: [
    'Schau dir die Tiere an, gleich fehlt hinter dem Vorhang eins.',
    'Zeig mit dem Stick auf das fehlende Tier und drück A.',
    'Schnell gibt mehr Punkte, Fehler beschenken die anderen.',
  ],
  controls: { joystick: 'Tier zeigen', a: 'Wählen', b: null },
  durationMs: 56_600,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
