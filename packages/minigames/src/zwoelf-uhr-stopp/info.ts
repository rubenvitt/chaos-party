import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Zwölf-Uhr-Stopp (MG-037, CHAOS-97): Vier Zeiger drehen auf einer großen Dachboden-Uhr. Kniff:
 * Jede Umdrehung ist schneller und mehr wert. Sicher früh stoppen oder auf die letzte zocken?
 */
export const ZWOELF_UHR_STOPP_INFO: MinigameInfo = {
  id: 'zwoelf-uhr-stopp',
  category: 'arcade',
  title: 'Zwölf-Uhr-Stopp',
  tagline: 'Stopp deinen Zeiger auf der Zwölf. Früh oder frech?',
  instructions: [
    'Dein Zeiger dreht drei Runden. Stopp ihn mit A auf der Zwölf!',
    'Jede Runde wird schneller, bringt dafür aber mehr Punkte.',
    'Trau dich ruhig. Aber wer gar nicht stoppt, bekommt nichts.',
  ],
  controls: { joystick: null, a: 'Stopp!', b: null },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
