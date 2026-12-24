import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Popcorn-Topf (MG-047, CHAOS-98): Der Topf schleudert Popcorn zu allen Körben. A hält den Korb
 * auf, loslassen schließt ihn und bringt den Inhalt in Sicherheit. Kniff: Ein verkohltes Korn im
 * offenen Korb verdirbt alles, was noch darin liegt.
 */
export const POPCORN_TOPF_INFO: MinigameInfo = {
  id: 'popcorn-topf',
  category: 'arcade',
  title: 'Popcorn-Topf',
  tagline: 'Korb auf, Korb zu – und bloß keine Kohle!',
  instructions: [
    'A halten: Korb auf. Loslassen: Korb zu, der Inhalt zählt.',
    'Verkohltes Korn im offenen Korb? Alles darin ist verdorben.',
    'Ab 6 Stück im Korb gibt es 3 extra, ein goldenes zählt 3.',
  ],
  controls: { joystick: null, a: 'Korb auf', b: null },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Popcorn',
  family: 'reflex-reaktion',
  ipadZone: true,
};
