/**
 * Taktstock-Kanon (MG-168) – Ansicht: Konzertbühne von vorn, oben auf dem Podest der Dirigent mit
 * großem Pfeil, davor das Orchester an Pulten. Ein Ring zieht sich bis zum Schlag zusammen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  SoloMinigame,
  STATE_COLOR,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BatonBot } from './bot.ts';
import { TAKTSTOCK_INFO as INFO } from './info.ts';
import { BatonLogic, type BatonEvent, type Musician } from './logic.ts';

const STAGE = arenaLayout({ form: 'eckig', halfX: 6.4, halfZ: 3.6 });
const MATT = { finish: 'matt', detail: 24 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;
const PODIUM = { x: 0, y: 1, z: 2.2 };
const ROW_Z = -1.7;
/** So hoch hängt der Pfeil des Dirigenten über dem Podest. */
const SIGN_Y = 3.1;

const FLOOR: readonly PropPart[] = [
  ['box', [12.6, 0.06, 7], '#a8483f', [0, 0.04, 0], MATT],
  ['box', [12.6, 0.07, 0.25], '#ffd43b', [0, 0.05, -3.2], LACK],
];
const CURTAIN: readonly PropPart[] = Array.from({ length: 14 }, (_, n): PropPart => {
  const x = (n - 6.5) * 1.02;
  return ['cyl', [1.05, 1.15, 4.6], n % 2 ? '#7d2e4f' : '#93395e', [x, 2.3, 4.2], MATT];
});
const STEPS: readonly PropPart[] = [
  ['cyl', [2.7, 3, 0.5], '#8a5a3c', [0, 0.25, 0], LACK],
  ['cyl', [2, 2.2, 0.5], '#b98c5a', [0, 0.75, 0], LACK],
];
const DESK: readonly PropPart[] = [
  ['cyl', [0.1, 0.1, 0.9], '#3d4758', [0, 0.45, 0], LACK],
  ['box', [1, 0.7, 0.06], SLOT_COLOR, [0, 1, 0], { ...LACK, rot: [-0.4] }],
  ['box', [0.8, 0.5, 0.05], '#fffaf0', [0, 1.02, 0.05], { ...MATT, rot: [-0.4] }],
  ['cyl', [0.7, 0.7, 0.06], '#3d4758', [0, 0.03, 0], LACK],
];
/** Pfeil nach oben, aufrecht zur Kamera; Farbe ersetzbar. */
const arrow = (color: string): readonly PropPart[] => [
  ['box', [0.34, 0.8, 0.12], color, [0, -0.25, 0], { ...LACK, emissive: 0.5 }],
  [
    'cyl',
    [0, 1.05, 0.7],
    color,
    [0, 0.45, 0],
    { ...LACK, emissive: 0.5, detail: 4, scale: [1, 1, 0.15] },
  ],
];
const DOT: readonly PropPart[] = [['ball', [0.34, 0.34, 0.12], '#ffffff', [0, 0, 0], LACK]];
const PULSE: readonly PropPart[] = [
  [
    'ring',
    [2.3, 0.12],
    '#ffffff',
    [0, 0, 0],
    { ...LACK, detail: 40, emissive: 0.6, rot: [Math.PI / 2] },
  ],
];
const BOARD: readonly PropPart[] = [
  ['cyl', [2.2, 2.2, 0.08], '#2b3142', [0, 0, 0.1], { ...MATT, detail: 40, rot: [Math.PI / 2] }],
];
const LAMP: readonly PropPart[] = [
  ['ball', [0.36], STATE_COLOR, [0, 0, 0], { ...LACK, emissive: 0.7 }],
];

type Desk = Record<'arrow' | 'dot' | 'good' | 'bad', TransformNode> & { readonly x: number };

class TaktstockKanon extends SoloMinigame<BatonLogic, BatonEvent> {
  private readonly desks = new Map<Slot, Desk>();
  private readonly sign = new Map<'pfeil' | 'punkt' | 'takt', TransformNode>();

  constructor() {
    super(INFO, 'taktstock', BatonLogic, BatonBot);
  }

  protected async build(stage: MinigameStage, logic: BatonLogic, ctx: Sdk.MinigameContext) {
    const position = { x: 0, y: 5.4, z: -11.6 };
    createCamera(stage, 'fest', STAGE, { position, target: { x: 0, y: 1.9, z: 0.6 } });
    await buildArena(stage, STAGE, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'buehnenboden', FLOOR, 0);
    buildProp(stage, 'vorhang', CURTAIN, 0, { compact: true });
    buildProp(stage, 'podest', STEPS, 0, { x: PODIUM.x, z: PODIUM.z });
    const y = PODIUM.y + SIGN_Y;
    buildProp(stage, 'tafel', BOARD, 0, { ...PODIUM, y });
    this.sign.set('pfeil', buildProp(stage, 'zeichen', arrow('#ffd43b'), 0, { ...PODIUM, y }));
    this.sign.set('punkt', buildProp(stage, 'ohnezeichen', DOT, 0, { ...PODIUM, y }));
    this.sign.set('takt', buildProp(stage, 'taktring', PULSE, 0, { ...PODIUM, y }));
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const index = logic.rest.indexOf(slot);
      await stage.pace();
      if (index >= 0) {
        const x = (index - (logic.rest.length - 1) / 2) * 3.4;
        buildProp(stage, 'pult', DESK, slot, { x, z: ROW_Z - 0.75, slotColor });
        const at = { x: x + 1.05, y: 1.9, z: ROW_Z, scale: 0.62 };
        this.desks.set(slot, {
          x,
          arrow: buildProp(stage, 'antwort', arrow(slotColor), slot, at),
          dot: buildProp(stage, 'still', DOT, slot, at),
          good: buildProp(stage, 'richtig', LAMP, slot, { ...at, y: 2.75, stateColor: '#5ed36a' }),
          bad: buildProp(stage, 'falsch', LAMP, slot, { ...at, y: 2.75, stateColor: '#ff4d4d' }),
        });
      }
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 2.1 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BatonLogic) {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: BatonLogic) {
    if (slot === logic.solo) return logic.conductor.dir === null ? 'zeigt nichts!' : undefined;
    return logic.lag === 1 ? 'eins hinterher' : 'zwei hinterher';
  }

  protected onEvent(event: BatonEvent, fx: Sdk.MinigameFx, logic: BatonLogic): void {
    switch (event.type) {
      case 'beat': {
        fx.sound('tick', { pitch: event.dir === null ? 0.5 : 0.8 + event.dir * 0.2 });
        return;
      }
      case 'canon': {
        fx.sound('go');
        fx.burst('confetti', { x: PODIUM.x, y: PODIUM.y + SIGN_Y, z: PODIUM.z }, '#ffd43b');
        return;
      }
      case 'right':
      case 'gift':
      case 'wrong': {
        const desk = this.desks.get(event.who.slot);
        const good = event.type !== 'wrong';
        const pitch = 1 + logic.rest.indexOf(event.who.slot) * 0.12;
        fx.sound(good ? 'coin' : 'buzz', { volume: good ? 0.4 : 0.5, pitch });
        const at = { x: (desk?.x ?? 0) + 1, y: 1.9, z: ROW_Z };
        fx.burst(good ? 'sparkle' : 'smoke', at, good ? '#5ed36a' : '#ff4d4d');
      }
    }
  }

  protected sync(dt: number, logic: BatonLogic): void {
    const now = logic.clock.time;
    const { dir } = logic.conductor;
    show(this.sign.get('pfeil'), this.sign.get('punkt'), dir);
    const left = Math.max(0, logic.nextBeatAt - now) / logic.beatS;
    this.sign.get('takt')?.scaling.setAll(1 + Math.min(1, left) * 0.9);
    this.sign.get('takt')?.setEnabled(!this.over);
    const boss = this.figures.get(logic.solo);
    // Hüpft auf jeden Schlag; der Blick geht zum Orchester (und zur Kamera).
    const hop = this.over ? 0 : Math.max(0, 1 - (now - logic.lastBeatAt) * 5) * 0.18;
    boss?.place(PODIUM.x, PODIUM.z, Math.PI, PODIUM.y + hop);
    boss?.show({ stunned: false, moving: false }, dt, this.over);
    for (const who of logic.musicians) this.syncMusician(who, dt, now);
  }

  private syncMusician(who: Musician, dt: number, now: number): void {
    const desk = this.desks.get(who.slot);
    if (!desk) return;
    show(desk.arrow, desk.dot, who.dir);
    const fresh = now - who.lastAt < 0.4 && !this.over;
    desk.good.setEnabled(fresh && who.last === 'gut');
    desk.bad.setEnabled(fresh && who.last === 'patzer');
    const figure = this.figures.get(who.slot);
    figure?.place(desk.x, ROW_Z, this.over ? Math.PI : Math.PI * 0.85);
    figure?.show({ stunned: false, moving: false }, dt, this.over);
  }
}

/** Pfeil in Richtung 0–3 (oben, rechts, unten, links) oder der Punkt für „nichts“. */
function show(node?: TransformNode, dot?: TransformNode, dir: number | null = null): void {
  node?.setEnabled(dir !== null);
  dot?.setEnabled(dir === null);
  if (node && dir !== null) node.rotation.z = (-dir * Math.PI) / 2;
}

export const taktstock: Sdk.MinigameModule = {
  info: INFO,
  create: () => new TaktstockKanon(),
};
