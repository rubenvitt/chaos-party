import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Zoofütterung (MG-160, CHAOS-109): Futter über den Zaun werfen, jedes Tier will nur sein Bild.
 * Kniff: Ein Affe schwingt am Seil davor hin und her und fängt, was ihm in die Bahn fliegt.
 * Eine Banane mag er so gern, dass er danach eine Weile Pause macht.
 */
export const ZOOFUETTERUNG_INFO: MinigameInfo = {
  id: 'zoofuetterung',
  category: 'arcade',
  title: 'Zoofütterung',
  tagline: 'Der Affe nimmt auch alles.',
  instructions: [
    'Ziel auf ein Tier und wirf mit A, was es sich wünscht.',
    'Der Affe schnappt Futter weg. Eine Banane macht ihn satt.',
    'Passt dein Futter gerade nicht, tausch es mit B.',
  ],
  controls: { joystick: 'Zielen', a: 'Werfen', b: 'Futter tauschen' },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
