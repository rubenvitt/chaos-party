import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Badewannen-Wellen (MG-030, CHAOS-96): Alle treiben in Schwimmringen in der Badewanne. A macht
 * einen Bauchklatscher; seine Welle färbt Gummienten und schiebt alles weg. Kniff: Wird der Stöpsel
 * gezogen, zählt nur, was der Strudel übrig lässt.
 */
export const BADEWANNEN_WELLEN_INFO: MinigameInfo = {
  id: 'badewannen-wellen',
  category: 'physics',
  title: 'Badewannen-Wellen',
  tagline: 'Rette deine Enten vor dem Strudel!',
  instructions: [
    'A = Bauchklatscher: Die Welle färbt Enten in deiner Farbe.',
    'Dann zieht der Strudel. Jede Ente, die übrig bleibt, zählt!',
    'Je länger du wartest, desto größer wird deine Welle.',
  ],
  controls: { joystick: 'Paddeln', a: 'Bauchklatscher', b: null },
  durationMs: 41_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
