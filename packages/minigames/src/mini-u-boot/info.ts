import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Mini-U-Boot (MG-137, CHAOS-107): Perlen vom Grund holen, bevor die Luft ausgeht. Kniff: A
 * schießt eine große Blase; wen sie trifft, den trägt sie nach oben, und er verliert eine Perle.
 */
export const MINI_U_BOOT_INFO: MinigameInfo = {
  id: 'mini-u-boot',
  category: 'arcade',
  title: 'Mini-U-Boot',
  tagline: 'Tief unten glitzert es. Hast du noch Luft?',
  instructions: [
    'Tauch zu den Perlen, die besten liegen ganz unten.',
    'Hol rechtzeitig oben Luft, sonst verlierst du Perlen.',
    'Mit A schießt du Blasen, die andere nach oben treiben.',
  ],
  controls: { joystick: 'Tauchen', a: 'Blase', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Perlen',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
