import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Rübenziehen (MG-055, CHAOS-99): Riesenrüben mit A und B im Wechsel aus dem Beet ziehen. Kniff: Die Rübe zieht
 * zurück. Wer dann noch zerrt, fällt auf den Hintern und die Rübe rutscht wieder hinein.
 */
export const RUEBENZIEHEN_INFO: MinigameInfo = {
  id: 'ruebenziehen',
  category: 'physics',
  title: 'Rübenziehen',
  tagline: 'Hau ruck! Und dann sofort loslassen.',
  instructions: [
    'Zieh mit A und B im Wechsel. Ohne Pause wirst du stärker.',
    'Wackeln die Blätter, zieht die Rübe gleich zurück: Stopp!',
    'Wer dann zieht, fällt um. Zuerst drei Rüben gewinnt.',
  ],
  controls: { joystick: null, a: 'Ziehen links', b: 'Ziehen rechts' },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'cm',
  family: 'pumpen-dosieren',
  ipadZone: true,
};
