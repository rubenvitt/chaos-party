import type { MinigameInfo } from '@chaos-party/minigame-sdk';

/**
 * Schnecke im Busch (MG-221, CHAOS-108): Eine Schnecke kriecht durch Büsche, und jeder drückt so
 * kurz wie möglich, bevor sie wieder herauskommt. Kniff: Drinnen wird sie mal schneller, mal
 * langsamer, nur die Spur glitzert.
 */
export const SCHNECKE_IM_BUSCH_INFO: MinigameInfo = {
  id: 'schnecke-im-busch',
  category: 'hybrid',
  title: 'Schnecke im Busch',
  tagline: 'Sie hat es nicht eilig. Du schon.',
  instructions: [
    'Die Schnecke kriecht in den Busch, und du siehst sie nicht mehr.',
    'Drück A, kurz bevor sie auf der anderen Seite herauskommt.',
    'In den Lücken glitzert ihre Spur. Kommst du zu spät, war es das.',
  ],
  controls: { joystick: null, a: 'Jetzt!', b: null },
  durationMs: 50_000,
  physics: false,
  scoring: 'higher',
  scoreUnit: 'Punkte',
  family: 'schaetzen-wahrnehmung',
  ipadZone: true,
};
