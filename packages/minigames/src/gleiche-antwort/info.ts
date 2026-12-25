import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Gleiche Antwort (MG-118, CHAOS-105): Gesucht ist die Antwort, die auch die anderen nehmen. Kniff:
 * Jeder hat heimlich einen Liebling, für den er am Tisch Stimmung machen darf. Geht auch offen.
 */
export const GLEICHE_ANTWORT_INFO: MinigameInfo = {
  id: 'gleiche-antwort',
  category: 'hybrid',
  title: 'Gleiche Antwort',
  tagline: 'Denk nicht an dich. Was nehmen die anderen?',
  instructions: [
    'Tipp die Antwort an, die wohl auch die anderen nehmen.',
    'Die größte Gruppe bekommt Punkte. Reden ist erlaubt!',
    'Gewinnt dein heimlicher Liebling mit Stern, zählt das extra.',
  ],
  controls: { joystick: 'Antwort zeigen', a: 'Festlegen', b: null },
  durationMs: 48_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  minPlayers: 3,
  family: 'bluff-geheime-wahl',
  ipadZone: true,
};
