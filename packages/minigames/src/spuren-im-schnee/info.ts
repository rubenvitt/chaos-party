import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Spuren im Schnee (MG-092, CHAOS-103): Tierspuren ansehen und den Weg nachhüpfen. Kniff: Neuschnee
 * deckt die Spuren zu, beim Führenden schneller, und wer fehlerfrei ankommt, schickt den anderen
 * eine Schneeböe.
 */
export const SPUREN_IM_SCHNEE_INFO: MinigameInfo = {
  id: 'spuren-im-schnee',
  category: 'hybrid',
  title: 'Spuren im Schnee',
  tagline: 'Der Fuchs kennt den Weg. Der Schnee mag keine Petzen.',
  instructions: [
    'Merk dir die Spuren und hüpf den Weg mit dem Stick nach.',
    'Trittst du daneben, steckst du erst einmal im Tiefschnee fest.',
    'Schaffst du ein Stück ohne Fehler, schneit es bei den anderen.',
  ],
  controls: { joystick: 'Hüpfen', a: null, b: null },
  durationMs: 55_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Schritte',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
