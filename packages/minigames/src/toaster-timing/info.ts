import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Toaster-Timing (MG-033, Pilotwelle CHAOS-91): Jede Person hat einen Toaster und lässt den
 * Toast im richtigen Moment hochspringen. Goldbraun gibt die meisten Punkte, blass wenig,
 * verkohlt nichts. Kniff: Jeder Toast röstet anders schnell, man muss das Tempo ablesen.
 */
export const TOASTER_TIMING_INFO: MinigameInfo = {
  id: 'toaster-timing',
  category: 'arcade',
  title: 'Toaster-Timing',
  tagline: 'Goldbraun oder Kohle? Lass den Toast rechtzeitig raus!',
  instructions: [
    'Lass deinen Toast mit A hochspringen, wenn er goldbraun ist.',
    'Zu früh ist er noch blass, zu spät hast du nur noch Kohle.',
    'Jeder Toast wird anders schnell braun. Schau genau hin!',
  ],
  controls: { joystick: null, a: 'Toast raus', b: null },
  durationMs: 25_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'timing-rhythmus',
  ipadZone: true,
};
