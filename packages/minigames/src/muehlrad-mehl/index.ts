/**
 * Mühlrad-Mehl (MG-053) – Ansicht: hinten dreht das große Mühlrad langsam oder schnell, vorn
 * füllen sich vier Säcke. Ein Messstab zeigt den Füllstand, fertige Säcke stapeln sich daneben.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { MehlBot } from './bot.ts';
import { MUEHLRAD_MEHL_INFO as INFO } from './info.ts';
import { MEHL_RULES as R, MehlLogic, type MehlEvent, type Miller } from './logic.ts';

const YARD = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 3.2 });
const LANE = 2.9;
const SACK_Z = -1.5;
const STACK = 8;
const SPEED = [0.5, 1.3, 3] as const;
const PACE = ['Rad gemütlich', 'Rad zügig', 'Rad rasend!'] as const;
const CLOTH = '#e9d5a8';
const FLOUR = '#fffaf0';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const MILL: readonly PropPart[] = [
  ['box', [3.4, 3.2, 1.6], '#fff1dc', [-3.2, 1.6, 3.4], MATT],
  ['cyl', [0.1, 3.9, 1.7], '#c9573f', [-3.2, 4, 3.4], { ...MATT, detail: 4, rot: [0, 0.785, 0] }],
  ['box', [0.8, 1.4, 0.1], '#8a5a3c', [-3.2, 0.7, 2.56], MATT],
  ['box', [8, 0.1, 1.2], '#58b9ea', [2, 0.06, 3], LACK],
];
const WHEEL: readonly PropPart[] = [
  ['ring', [3.6, 0.2], '#8a5a3c', [0, 0, 0], { ...MATT, detail: 28, rot: [1.57] }],
  ['cyl', [0.6, 0.6, 0.5], '#6b4428', [0, 0, 0], { ...MATT, rot: [1.57] }],
  ...Array.from({ length: 4 }, (_, n): PropPart => {
    const rot = [0, 0, (n / 4) * Math.PI];
    return ['box', [3.9, 0.16, 0.5], '#a8784a', [0, 0, 0], { ...MATT, rot }];
  }),
];
const SACK: readonly PropPart[] = [
  ['ball', [1.35, 1.5, 1.1], CLOTH, [0, 0.72, 0], MATT],
  ['cyl', [0.75, 0.95, 0.4], CLOTH, [0, 1.45, 0], MATT],
  ['ball', [0.68, 0.3, 0.68], FLOUR, [0, 1.62, 0], MATT],
  ['ball', [0.5, 0.5, 0.1], SLOT_COLOR, [0, 0.8, -0.53], LACK],
];
const ROPE: readonly PropPart[] = [
  ['ring', [0.95, 0.16], '#c0392b', [0, 0, 0], LACK],
  ['ball', [0.28], '#c0392b', [0, 0, -0.5], LACK],
];
const BUNDLE: readonly PropPart[] = [
  ['ball', [0.62, 0.5, 0.55], CLOTH, [0, 0.24, 0], { ...MATT, detail: 8 }],
  ['ball', [0.24], SLOT_COLOR, [0, 0.5, 0], { ...MATT, detail: 6 }],
];
/** Messstab: unten hell, der rote Bereich oben ist prall. */
const GAUGE_TALL = 2;
const GAUGE: readonly PropPart[] = [
  ['box', [0.3, GAUGE_TALL, 0.1], '#ffffff', [0, GAUGE_TALL / 2, 0], MATT],
  [
    'box',
    [0.32, GAUGE_TALL * (1 - R.plumpFrom / R.burst), 0.12],
    '#3ddc68',
    [0, GAUGE_TALL * ((1 + R.plumpFrom / R.burst) / 2), 0],
    { ...MATT, emissive: 0.3 },
  ],
  ['box', [0.46, 0.1, 0.16], '#e0233d', [0, GAUGE_TALL, 0], LACK],
];
const POINTER: readonly PropPart[] = [
  ['cyl', [0, 0.34, 0.36], SLOT_COLOR, [0.32, 0, -0.05], { ...LACK, rot: [0, 0, 1.57] }],
];
const STREAM: readonly PropPart[] = [
  ['cyl', [0.3, 0.16, 1.2], FLOUR, [0, 0, 0], { ...MATT, alpha: 0.9, detail: 8 }],
];

interface Stand extends Record<'sack' | 'rope' | 'pointer' | 'stream', TransformNode> {
  readonly x: number;
  readonly stack: readonly TransformNode[];
}

class MuehlradMehl extends KitMinigame<MehlLogic, MehlEvent> {
  private readonly stands = new Map<Slot, Stand>();
  private wheel: TransformNode | null = null;
  private spin: number = SPEED[1];

  constructor() {
    super(INFO, 'mehl', MehlLogic, MehlBot);
  }

  protected async build(stage: MinigameStage, _logic: MehlLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', YARD, {
      position: { x: 0, y: 5.4, z: -12.6 },
      target: { x: 0, y: 1.5, z: 0 },
    });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('muehle'), MILL, 'muehle', 0);
    this.wheel = buildProp(stage, 'muehlrad', WHEEL, 0, { x: 0.6, y: 2, z: 3 });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'messstab', GAUGE, slot, { x: x - 1.02, z: SACK_Z });
      const stack = Array.from({ length: STACK }, (_, n) =>
        buildProp(stage, 'mehlstapel', BUNDLE, `${String(slot)}-${String(n)}`, {
          x: x + 0.72 + (n % 2) * 0.5,
          y: Math.floor(n / 2) * 0.44,
          z: -0.1 - (n % 2) * 0.1,
          slotColor,
          hidden: true,
        }),
      );
      this.stands.set(slot, {
        x,
        stack,
        sack: buildProp(stage, 'mehlsack', SACK, slot, { x, z: SACK_Z, slotColor }),
        rope: buildProp(stage, 'schnur', ROPE, slot, { x, z: SACK_Z, hidden: true }),
        pointer: buildProp(stage, 'fuellzeiger', POINTER, slot, {
          x: x - 1.02,
          z: SACK_Z - 0.1,
          slotColor,
        }),
        stream: buildProp(stage, 'mehlstrahl', STREAM, slot, { x, z: SACK_Z, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: MehlLogic) {
    if (input.type === 'press' && input.button === 'a') return logic.press(slot);
    return input.type === 'release' && input.button === 'a' ? logic.release(slot) : null;
  }

  protected override status(slot: Slot, logic: MehlLogic) {
    const me = logic.miller(slot);
    if (!me) return undefined;
    if (logic.clock.time < me.sweepUntil) return 'geplatzt!';
    if (logic.knot(me) > 0) return 'bindet zu …';
    return me.fill >= R.plumpFrom ? 'prall!' : undefined;
  }

  protected override banner(logic: MehlLogic) {
    return PACE[logic.gear];
  }

  protected onEvent(event: MehlEvent, fx: Sdk.MinigameFx, logic: MehlLogic): void {
    const at = { x: this.stands.get(event.slot ?? 1)?.x ?? 0, y: 1.8, z: SACK_Z };
    switch (event.type) {
      case 'gear': {
        fx.sound('splash', { volume: 0.4, pitch: 0.6 + logic.gear * 0.4 });
        return;
      }
      case 'grind': {
        fx.sound('hit', { volume: 0.2, pitch: 1.4 - (event.amount ?? 0) * 0.03 });
        return;
      }
      case 'light': {
        fx.sound('buzz', { volume: 0.3 });
        return;
      }
      case 'tie': {
        fx.sound('coin', { pitch: (event.amount ?? 0) > R.burst ? 1.3 : 1 });
        if ((event.amount ?? 0) > R.burst) fx.burst('stars', at);
        else fx.burst('sparkle', at);
        return;
      }
      case 'burst': {
        fx.sound('bump');
        fx.burst('smoke', at, FLOUR);
        fx.burst('impact', at, FLOUR);
        return;
      }
      case 'goal': {
        fx.sound('cheer');
        fx.burst('confetti', at);
      }
    }
  }

  protected sync(dt: number, logic: MehlLogic): void {
    this.spin += (SPEED[logic.gear] - this.spin) * Math.min(1, dt * 4);
    if (this.wheel) this.wheel.rotation.z -= this.spin * dt;
    for (const me of logic.millers) this.syncOne(me, logic, dt);
  }

  private syncOne(me: Miller, logic: MehlLogic, dt: number): void {
    const stand = this.stands.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!stand || !figure) return;
    const now = logic.clock.time;
    const { x, sack, rope, stream, pointer } = stand;
    const full = me.fill / R.burst;
    const swept = now < me.sweepUntil;
    // Volle Säcke zittern, umso mehr, je näher das Platzen ist.
    const shiver = Math.max(0, full - R.trickleFrom / R.burst) * Math.sin(now * 45) * 0.25;
    sack.setEnabled(!swept);
    sack.position.x = x + shiver;
    sack.scaling.set(0.62 + full * 0.5, 0.45 + full * 0.62, 0.62 + full * 0.5);
    const knot = logic.knot(me);
    rope.setEnabled(knot > 0 && !this.over);
    rope.position.y = (0.45 + full * 0.62) * 1.42;
    rope.scaling.setAll(1.7 - knot * 0.8);
    rope.rotation.y = knot * 9;
    stream.setEnabled(now - me.groundAt < 0.14 && !this.over);
    stream.position.y = sack.scaling.y * 1.6 + 0.6;
    pointer.position.y = Math.min(1.04, full) * GAUGE_TALL;
    for (const [n, bundle] of stand.stack.entries()) bundle.setEnabled(n < me.sacks);
    const work = now - me.groundAt < 0.16 ? 0.12 : 0;
    figure.place(x, 0.1, Math.PI, work);
    figure.show({ stunned: swept, moving: knot > 0 }, dt, this.over);
  }
}

export const muehlradMehl: Sdk.MinigameModule = {
  info: INFO,
  create: () => new MuehlradMehl(),
};
