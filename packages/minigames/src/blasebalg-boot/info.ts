import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Blasebalg-Boot (MG-218, CHAOS-107): A pustet links ins Segel, B rechts, beide zusammen geben
 * geraden Schub. Kniff: Der Balg braucht einen Moment, bis er wieder voll ist, und wer dicht neben
 * einem anderen Boot pustet, schiebt es mit an.
 */
export const BLASEBALG_BOOT_INFO: MinigameInfo = {
  id: 'blasebalg-boot',
  category: 'physics',
  title: 'Blasebalg-Boot',
  tagline: 'Kein Wind? Dann mach dir welchen!',
  instructions: [
    'Umrunde die Bojen der Reihe nach, deine nächste leuchtet.',
    'Mit A pustest du dich nach rechts, mit B nach links.',
    'Lass den Balg erst voll werden, dann schiebt er am besten.',
  ],
  controls: { joystick: null, a: 'Links pusten', b: 'Rechts pusten' },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'fahrzeuge-schwung',
  ipadZone: true,
};
