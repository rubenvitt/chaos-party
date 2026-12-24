import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Hüpfburg-Hoppla (MG-024, CHAOS-96): Alle hüpfen von allein. A lässt einen hinunterplumpsen und
 * katapultiert alle daneben in die Luft. Kniff: Oben hängen Sterne, an die nur kommt, wen jemand
 * anderes hochwirft – oder man wirft über den Rand. Gleichzeitiger Plumps = Doppelwurf.
 */
export const HUEPFBURG_HOPPLA_INFO: MinigameInfo = {
  id: 'huepfburg-hoppla',
  category: 'physics',
  title: 'Hüpfburg-Hoppla',
  tagline: 'Wer dich hochwirft, schenkt dir vielleicht Sterne.',
  instructions: [
    'A = Plumps: Wirft alle daneben hoch und nach außen.',
    'Sterne oben: 2 für den Flug, 1 für den Wurf. Rausfallen: −2.',
    'Rauswurf 4. Zuerst 15 gewinnt. Daneben plumpsen macht platt!',
  ],
  controls: { joystick: 'Hüpfen', a: 'Plumps', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'rempeln-schubsen',
  ipadZone: true,
};
