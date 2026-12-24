import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Wackelturm – Hybrid-Minispiel (CHAOS-29, CHAOS-32, EXP-007): schnell greifen und sanft
 * lenken (Ausführung) plus Turmhöhe, Goldumweg und Rempeln abwägen (Taktik).
 */
export const WACKELTURM_INFO: MinigameInfo = {
  id: 'wackelturm',
  category: 'hybrid',
  title: 'Wackelturm',
  tagline: 'Stapelt Törtchen auf den Kopf. Je höher, desto wackliger!',
  instructions: [
    'Nimm mit A Törtchen vom Berg und trag den Turm in dein Nest.',
    'Ab sechs Stück zählt er doppelt. Lauf vorsichtig, er wackelt!',
    'Hast du nichts dabei, rempel mit B fremde Türme um und klau sie.',
  ],
  controls: { joystick: 'Laufen', a: 'Greifen', b: 'Rempeln' },
  durationMs: 35_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'balance-stapeln',
  ipadZone: true,
};
