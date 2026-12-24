/**
 * Luftmatratze (MG-051) – Ansicht: Teich von oben, vier Stege. Auf jedem wölbt sich eine Matratze
 * Rille für Rille auf. Das Leck spritzt als Fontäne, umso höher, je größer es ist.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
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
import { MatratzeBot } from './bot.ts';
import { LUFTMATRATZE_INFO as INFO } from './info.ts';
import { MATRATZE_RULES as R, MatratzeLogic, type MatratzeEvent, type Mattress } from './logic.ts';

const POND = arenaLayout({ form: 'eigenbereiche', zoneHalf: 2.25, gap: 0.9 });
/** Rillen der Matratze liegen nebeneinander in x. */
const RIB = 0.62;
const WATER = '#8fe3ff';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const MATTRESS: readonly PropPart[] = [
  ...Array.from({ length: R.spots }, (_, n): PropPart => {
    const x = (n - (R.spots - 1) / 2) * RIB;
    const color = n % 2 === 0 ? SLOT_COLOR : '#ffffff';
    return ['cyl', [RIB * 1.08, RIB * 1.08, 2.3], color, [x, 0.3, 0], { ...LACK, rot: [1.57] }];
  }),
  ['ball', [0.9, 0.5, 2], '#ffffff', [-1.55, 0.36, 0], LACK],
];
const LEAK: readonly PropPart[] = [
  ['ring', [0.95, 0.13], '#e0233d', [0, 0.1, 0], { ...LACK, emissive: 0.4 }],
  ['ball', [0.24], '#ffffff', [0.5, 0.7, 0.3], { ...MATT, alpha: 0.9 }],
  ['ball', [0.22], '#ffffff', [-0.5, 0.75, 0.2], { ...MATT, alpha: 0.9 }],
  ['ball', [0.2], '#ffffff', [0.05, 0.7, -0.55], { ...MATT, alpha: 0.9 }],
  ['cyl', [0.7, 0.06, 1.1], WATER, [0, 0.55, 0], { ...LACK, alpha: 0.75, emissive: 0.3 }],
  ['ball', [0.34], '#ffffff', [0.12, 1.1, 0.05], { ...MATT, alpha: 0.9 }],
  ['ball', [0.26], '#ffffff', [-0.16, 1.2, -0.05], { ...MATT, alpha: 0.9 }],
];
const PATCH: readonly PropPart[] = [
  ['cyl', [0.7, 0.7, 0.12], '#ff6b6b', [0, 0, 0], LACK],
  ['box', [0.44, 0.06, 0.14], '#ffffff', [0, 0.08, 0], LACK],
  ['box', [0.14, 0.06, 0.44], '#ffffff', [0, 0.08, 0], LACK],
];
const PUMP: readonly PropPart[] = [
  ['box', [0.9, 0.12, 0.6], '#454b5c', [0, 0.06, 0], LACK],
  ['cyl', [0.44, 0.5, 0.8], SLOT_COLOR, [0, 0.5, 0], LACK],
];
const HANDLE: readonly PropPart[] = [
  ['cyl', [0.12, 0.12, 0.8], '#c9ced6', [0, 0, 0], { ...LACK, finish: 'metall' }],
  ['box', [0.95, 0.16, 0.18], '#ffd43b', [0, 0.42, 0], LACK],
];

type Raft = Record<'mattress' | 'leak' | 'patch' | 'handle', TransformNode> & {
  readonly x: number;
  readonly z: number;
};

class Luftmatratze extends KitMinigame<MatratzeLogic, MatratzeEvent> {
  private readonly rafts = new Map<Slot, Raft>();

  constructor() {
    super(INFO, 'matratze', MatratzeLogic, MatratzeBot);
  }

  protected async build(stage: MinigameStage, _logic: MatratzeLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', POND, { zoom: 0.82 });
    await buildArena(stage, POND, { ort: 'teich', players: ctx.players, kulisse: true });
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const { x, z } = POND.zones[index] ?? { x: 0, z: 0 };
      await stage.pace();
      buildProp(stage, 'pumpe', PUMP, slot, { x: x + 1.35, y: 0.05, z: z - 1.4, slotColor });
      this.rafts.set(slot, {
        x,
        z,
        mattress: buildProp(stage, 'matratze', MATTRESS, slot, { x, y: 0.05, z, slotColor }),
        leak: buildProp(stage, 'leck', LEAK, slot, { hidden: true }),
        patch: buildProp(stage, 'flicken', PATCH, slot, { hidden: true }),
        handle: buildProp(stage, 'pumpengriff', HANDLE, slot, { x: x + 1.35, z: z - 1.4 }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: MatratzeLogic) {
    if (input.type !== 'press' && input.type !== 'release') return null;
    if (input.button === 'b') return logic.hold(slot, input.type === 'press');
    return input.type === 'press' ? logic.pump(slot) : null;
  }

  protected override status(slot: Slot, logic: MatratzeLogic) {
    const me = logic.mattress(slot);
    if (me?.leak) return me.holding ? 'flickt …' : 'Leck!';
    return me && me.fulls > 0 ? `${String(me.fulls)} voll` : undefined;
  }

  protected onEvent({ type, slot }: MatratzeEvent, fx: Sdk.MinigameFx, logic: MatratzeLogic) {
    const raft = this.rafts.get(slot);
    const at = { x: raft?.x ?? 0, y: 0.9, z: raft?.z ?? 0 };
    switch (type) {
      case 'pump': {
        const air = (logic.mattress(slot)?.air ?? 0) / R.full;
        fx.sound('whoosh', { volume: 0.25, pitch: 0.8 + air * 0.8 });
        return;
      }
      case 'pfft': {
        fx.sound('pop', { volume: 0.12, pitch: 0.5 });
        return;
      }
      case 'leak': {
        fx.sound('splash', { volume: 0.4, pitch: 1.5 });
        fx.burst('splash', at, WATER);
        return;
      }
      case 'seal': {
        fx.sound('hit', { volume: 0.4 });
        fx.burst('sparkle', at);
        return;
      }
      case 'full': {
        fx.sound('coin');
        fx.burst('confetti', at);
      }
    }
  }

  protected sync(dt: number, logic: MatratzeLogic): void {
    for (const me of logic.mattresses) this.syncOne(me, logic.clock.time, dt);
  }

  private syncOne(me: Mattress, now: number, dt: number): void {
    const raft = this.rafts.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!raft || !figure) return;
    const { x, z } = raft;
    const air = me.air / R.full;
    // Leer liegt sie schlaff und breit da, voll steht sie prall.
    raft.mattress.scaling.set(0.86 + air * 0.16, 0.14 + air * 1.1, 0.72 + air * 0.32);
    const spotX = x + ((me.leak?.spot ?? 0) - (R.spots - 1) / 2) * RIB;
    const top = 0.15 + air * 0.62;
    const holding = me.holding && me.leak !== null && !this.over;
    raft.leak.setEnabled(me.leak !== null && !holding && !this.over);
    raft.leak.position.set(spotX, top, z + 0.4);
    const size = 0.55 + (me.leak?.size ?? 1) * 0.25;
    raft.leak.scaling.set(size, size * (1 + Math.sin(now * 30) * 0.12), size);
    raft.patch.setEnabled(holding);
    raft.patch.position.set(spotX, top + 0.1, z + 0.4);
    raft.patch.scaling.setAll(0.7 + (me.leak?.sealed ?? 0) * 0.6);
    // Der Griff springt nach dem Hub in der Zeit hoch, nach der sich der nächste lohnt.
    const stroke = Math.min(1, (now - me.strokeAt) / R.strokeS);
    raft.handle.position.y = 0.75 + stroke * 0.5;
    if (holding) figure.place(spotX, z - 0.75, 0, 0.1);
    else figure.place(x + 1.35, z - 1.85, 0, 0.08 + stroke * 0.12);
    figure.show({ stunned: false, moving: false, dashing: holding }, dt, this.over);
  }
}

export const luftmatratze: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Luftmatratze(),
};
