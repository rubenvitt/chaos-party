import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schneewalze (MG-216, CHAOS-106): Vier Schlitten gleiten oben am Hang hin und her und lassen
 * Schneebälle hinabrollen, die eine farbige Bahn hinterlassen. Kniff: Lange halten macht den Ball
 * groß; große malen breit und weit, rutschen aber gern in fremde Bahnen ab.
 */
export const SCHNEEWALZE_INFO: MinigameInfo = {
  id: 'schneewalze',
  category: 'arcade',
  title: 'Schneewalze',
  tagline: 'Roll den Hang in deiner Farbe voll!',
  instructions: [
    'Dein Schlitten fährt von allein. Halt A, dann wächst der Ball.',
    'Lass im richtigen Moment los, und er malt eine Bahn hinunter.',
    'Dicke Bälle malen breit, kommen aber leicht vom Weg ab!',
  ],
  controls: { joystick: null, a: 'Ball rollen', b: null },
  durationMs: 40_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Felder',
  family: 'revier-malen',
  ipadZone: true,
};
