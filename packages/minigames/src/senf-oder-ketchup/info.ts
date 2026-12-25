import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Senf oder Ketchup (MG-223, CHAOS-109): Würstchen rollen unter zwei Tuben durch, das Fähnchen
 * zeigt die Soße. Kniff: Eine Tube spritzt verzögert, und mit jedem Druck verstopft sie mehr. Man
 * drückt also immer früher, bis sie rülpst und wieder frei ist.
 */
export const SENF_ODER_KETCHUP_INFO: MinigameInfo = {
  id: 'senf-oder-ketchup',
  category: 'arcade',
  title: 'Senf oder Ketchup',
  tagline: 'Geduld, gleich kommt was raus.',
  instructions: [
    'Drück A für Senf und B für Ketchup, je nach Fähnchen.',
    'Die Tuben spritzen verzögert, also drück ein bisschen vorher.',
    'Mit jedem Druck verstopfen sie mehr, bis es kräftig rülpst.',
  ],
  controls: { joystick: null, a: 'Senf', b: 'Ketchup' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
