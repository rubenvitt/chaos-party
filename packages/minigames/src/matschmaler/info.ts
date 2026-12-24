import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Matschmaler (MG-121, Pilotwelle CHAOS-91): Alle laufen über die Wiese und färben sie mit
 * Matsch in ihrer Farbe. Kniff: A macht einen Bauchplatscher (großer Fleck, danach benommen),
 * ein angekündigter Regenschauer wäscht einen Streifen wieder weg.
 */
export const MATSCHMALER_INFO: MinigameInfo = {
  id: 'matschmaler',
  category: 'arcade',
  title: 'Matschmaler',
  tagline: 'Färb die Wiese mit Matsch in deiner Farbe!',
  instructions: [
    'Lauf über die Wiese. Wo du warst, gehört sie dir.',
    'Mit A platschst du auf den Bauch. Riesenfleck, kurz Sternchen!',
    'Meide die blauen Streifen, da wäscht der Regen gleich alles weg.',
  ],
  controls: { joystick: 'Laufen', a: 'Bauchplatscher', b: null },
  durationMs: 25_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Felder',
  family: 'revier-malen',
  ipadZone: true,
};
