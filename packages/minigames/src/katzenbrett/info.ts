import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Katzenbrett (MG-209, CHAOS-101): eine Katze schläft auf dem Brett über dem Bach. Kniff: Springen Fische, lehnt sie sich im
 * Schlaf danach, und man muss gegenneigen, bevor sie rutscht.
 */
export const KATZENBRETT_INFO: MinigameInfo = {
  id: 'katzenbrett',
  category: 'physics',
  title: 'Katzenbrett',
  tagline: 'Sie schläft. Sie träumt von Fisch. Sie rutscht.',
  instructions: [
    'Halt A, um dein Brett links zu senken, und B für rechts.',
    'Bleibt die Katze in der Mitte liegen, schnurrt sie dir Punkte.',
    'Springt ein Fisch, lehnt sie sich hin. Neig rechtzeitig dagegen.',
  ],
  controls: { joystick: null, a: 'Links senken', b: 'Rechts senken' },
  durationMs: 45_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'balance-stapeln',
  ipadZone: true,
};
