import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schafe ins Gatter (MG-185, CHAOS-112): die Herde gemeinsam ins Gatter treiben. Kniff: Wer rennt,
 * treibt schneller, erschreckt aber die Herde, und am Gatter hüpfen die Schafe wieder heraus.
 */
export const SCHAFE_GATTER_INFO: MinigameInfo = {
  id: 'schafe-gatter',
  category: 'hybrid',
  title: 'Schafe ins Gatter',
  tagline: 'Wer hat das Tor offen gelassen?',
  instructions: [
    'Schafe laufen vor dir weg. Treib sie rechts durchs Tor!',
    'Punkte bekommst du, wenn du ein Schaf am weitesten treibst.',
    'Geh langsam. Wer am Gatter rennt, scheucht sie wieder raus.',
  ],
  controls: { joystick: 'Gehen und rennen', a: null, b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'koop-chaos',
  minPlayers: 2,
  ipadZone: true,
  teamPlay: { form: 'koop', withThree: true, withTwo: true },
};
