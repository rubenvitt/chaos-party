import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Spielzeug-Waschstraße (MG-159, CHAOS-109): Der Stick ist der Schwamm, er liegt genau dort auf
 * dem Auto, wohin er zeigt. Kniff: Der Hund kommt aus dem Matsch und schüttelt sich mitten in der
 * Halle. Wer rechtzeitig die Plane hält, bleibt sauber, schrubbt aber solange nicht.
 */
export const SPIELZEUG_WASCHSTRASSE_INFO: MinigameInfo = {
  id: 'spielzeug-waschstrasse',
  category: 'arcade',
  title: 'Spielzeug-Waschstraße',
  tagline: 'Sauber! Oh nein, der Hund.',
  instructions: [
    'Reib mit dem Stick den Matsch von deinem Auto.',
    'Schüttelt sich der Hund, halte mit A die Plane davor.',
    'Mit B schickst du es raus. Nur sauber bringt es richtig viel.',
  ],
  controls: { joystick: 'Schrubben', a: 'Plane halten', b: 'Abschicken' },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'hektik-kueche',
  ipadZone: true,
};
