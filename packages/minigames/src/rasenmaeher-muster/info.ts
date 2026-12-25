import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Rasenmäher-Muster (MG-122, CHAOS-106): Jeder Mäher fährt von selbst, der Stick gibt nur die
 * Richtung vor. Kniff: Je länger die Bahn schnurgerade durch hohes Gras läuft, desto mehr zählt
 * jedes Feld; jede Kurve fängt wieder bei eins an.
 */
export const RASENMAEHER_MUSTER_INFO: MinigameInfo = {
  id: 'rasenmaeher-muster',
  category: 'arcade',
  title: 'Rasenmäher-Muster',
  tagline: 'Zieh schnurgerade Bahnen durchs hohe Gras!',
  instructions: [
    'Dein Mäher fährt von allein. Du sagst ihm nur, wohin.',
    'Je länger du geradeaus mähst, desto mehr zählt jedes Feld.',
    'Fahr um Steine und Maulwurfshügel herum, sonst stotterst du.',
  ],
  controls: { joystick: 'Richtung', a: null, b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'revier-malen',
  ipadZone: true,
};
