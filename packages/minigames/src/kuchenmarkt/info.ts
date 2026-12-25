import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Kuchenmarkt (MG-116, CHAOS-105): Geheimer Preis gegen die anderen Stände. Kniff: Alle sehen, wie
 * viele Gäste kommen; sie kaufen von billig nach teuer, bis alle satt sind.
 */
export const KUCHENMARKT_INFO: MinigameInfo = {
  id: 'kuchenmarkt',
  category: 'hybrid',
  title: 'Kuchenmarkt',
  tagline: 'Welcher Preis verkauft deinen Kuchen?',
  instructions: [
    'Schreib heimlich einen Preis für deine drei Kuchen auf.',
    'Die Gäste kaufen am billigsten Stand, bis er leer ist.',
    'Schau, wie viele Gäste kommen, und bleib knapp billiger!',
  ],
  controls: { joystick: 'Preis zeigen', a: 'Aufschreiben', b: null },
  durationMs: 50_400,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Münzen',
  family: 'bluff-geheime-wahl',
  secretChoice: true,
  ipadZone: true,
};
