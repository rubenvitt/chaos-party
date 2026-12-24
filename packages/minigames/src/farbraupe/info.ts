import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Farbraupe (MG-099, CHAOS-103): Eine Riesenraupe zeigt eine Farbfolge, die kleinen Raupen fressen
 * Blätter in dieser Reihenfolge und wachsen. Kniff: Die Blätter verfärben sich langsam, und man darf
 * anderen das Ende abknabbern.
 */
export const FARBRAUPE_INFO: MinigameInfo = {
  id: 'farbraupe',
  category: 'arcade',
  title: 'Farbraupe',
  tagline: 'Die kleine Raupe Nimmersatt hatte es leichter.',
  instructions: [
    'Merk dir die Farben der Riesenraupe und friss mit A genau so.',
    'Das richtige Blatt lässt dich wachsen, ein falsches schrumpfen.',
    'Mit A kannst du auch anderen Raupen das Ende abknabbern.',
  ],
  controls: { joystick: 'Kriechen', a: 'Fressen', b: null },
  durationMs: 60_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Glieder',
  family: 'gedaechtnis-muster',
  ipadZone: true,
};
