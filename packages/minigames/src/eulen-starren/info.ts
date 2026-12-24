import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Eulen-Starren (MG-048, CHAOS-98): Wettstarren bei Nacht. Je länger die Augen offen sind, desto
 * mehr zählt der Moment, in dem die Glühbirne aufleuchtet, aber irgendwann tränen sie. Kniff: A
 * blinzelt, und bunte Ablenkungen glimmen genauso auf wie die Birne.
 */
export const EULEN_STARREN_INFO: MinigameInfo = {
  id: 'eulen-starren',
  category: 'arcade',
  title: 'Eulen-Starren',
  tagline: 'Wer zuletzt blinzelt, blinzelt am besten!',
  instructions: [
    'Augen offen, wenn die Glühbirne aufblitzt: Punkte!',
    'Je länger du schon starrst, desto mehr. Zu lange? Tränen!',
    'A blinzelt und macht frisch. Bunte Lichter sind nur Ablenkung.',
  ],
  controls: { joystick: null, a: 'Blinzeln', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'reflex-reaktion',
  ipadZone: true,
};
