import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Murmelbahn-Merken (MG-211, CHAOS-103): Sterne, Löcher und Gläser einer Murmelbahn merken, dann
 * die eigene Murmel blind durch die Weichen lenken. Kniff: Alle Murmeln rollen gleichzeitig, und
 * wer auf dieselbe Weiche will, prallt ab und landet in der falschen Rinne.
 */
export const MURMELBAHN_MERKEN_INFO: MinigameInfo = {
  id: 'murmelbahn-merken',
  category: 'physics',
  title: 'Murmelbahn-Merken',
  tagline: 'Eben war das Loch doch noch woanders. Oder?',
  instructions: [
    'Merk dir Sterne, Löcher und dein Glas, gleich ist alles zu.',
    'Mit A lenkst du deine Murmel nach links, mit B nach rechts.',
    'Wollen zwei Murmeln an dieselbe Stelle, prallen beide ab.',
  ],
  controls: { joystick: null, a: 'Links', b: 'Rechts' },
  durationMs: 48_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
