import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Vier-Arm-Waage (MG-076, CHAOS-101): Gewichte auf eine Waage mit vier Armen legen. Kniff: Jedes Gewicht verändert alle vier Arme,
 * und eine zu schwere Schale kippt aus. Das kann man auch anderen antun.
 */
export const VIER_ARM_WAAGE_INFO: MinigameInfo = {
  id: 'vier-arm-waage',
  category: 'hybrid',
  title: 'Vier-Arm-Waage',
  tagline: 'Hier darfst du dich mal so richtig hängen lassen.',
  instructions: [
    'Heb Gewichte auf und leg sie mit A in eine der vier Schalen.',
    'Je tiefer deine Schale hängt, desto schneller gibt es Punkte.',
    'Übertreib es nicht! Hängt sie zu tief, rutscht alles herunter.',
  ],
  controls: { joystick: 'Laufen', a: 'Ablegen', b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'balance-stapeln',
  ipadZone: true,
};
