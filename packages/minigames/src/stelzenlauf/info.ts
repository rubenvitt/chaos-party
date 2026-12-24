import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Stelzenlauf (MG-079, CHAOS-101): A und B setzen die Stelzen. Kniff: Jeder Schritt schiebt einen zur anderen Seite. Eine
 * Wackelanzeige verrät, welche Stelze einen auffängt; Matsch schluckt den halben Schritt.
 */
export const STELZENLAUF_INFO: MinigameInfo = {
  id: 'stelzenlauf',
  category: 'physics',
  title: 'Stelzenlauf',
  tagline: 'Endlich mal groß. Leider nur kurz.',
  instructions: [
    'Setz mit A die linke Stelze vor und mit B die rechte.',
    'Kippst du nach links, hilft die linke Stelze, sonst die rechte.',
    'Ruhige Schritte sind die längsten. Im Matsch steckst du fest.',
  ],
  controls: { joystick: null, a: 'Links', b: 'Rechts' },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'm',
  family: 'balance-stapeln',
  ipadZone: true,
};
