/**
 * Wasserrutsche (MG-087) – Ansicht: Verfolger hinter vier Rinnen. Jede Rinne rollt für sich und
 * neigt sich in der Kurve. Ein bis drei Pfeile kündigen an, wie scharf es wird.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  goalArch,
  KitMinigame,
  LaneView,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  showAt,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RutschBot } from './bot.ts';
import { WASSERRUTSCHE_INFO as INFO } from './info.ts';
import { RUTSCH_RULES as R, RutschLogic, type RutschEvent, type Slider } from './logic.ts';

const LANE = 3.1;
const POOL = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: LANE, length: 18 });
const NEAR = -8.5;
const FAR = 10;
/** Halbe Breite und Höhe des Randes der Rinne. */
const WIDE = 1.2;
const RIM = 0.75;
const LIFT = 0.35;
const FOAM_GAP = 4.5;
const RING_GAP = 5.5;
const LACK = { finish: 'lack', detail: 14 } as const;
const WATER = { finish: 'glanz' } as const;

const LONG = FAR - NEAR;
const TROUGH: readonly PropPart[] = [
  ['box', [1.3, 0.1, LONG], '#5cc4ef', [0, 0, 0], WATER],
  ['box', [0.95, 0.1, LONG], '#3fb0e6', [-0.98, 0.3, 0], { ...WATER, rot: [0, 0, -0.75] }],
  ['box', [0.95, 0.1, LONG], '#3fb0e6', [0.98, 0.3, 0], { ...WATER, rot: [0, 0, 0.75] }],
  ['box', [0.16, 0.2, LONG], SLOT_COLOR, [-1.36, 0.66, 0], LACK],
  ['box', [0.16, 0.2, LONG], SLOT_COLOR, [1.36, 0.66, 0], LACK],
];
const FOAM: readonly PropPart[] = [
  ['box', [0.7, 0.03, 0.12], '#ffffff', [0.1, 0.07, 0]],
  ['box', [0.4, 0.03, 0.1], '#ffffff', [-0.3, 0.07, 0.8]],
];
/** Kurvenpfeil nach rechts (+x): dorthin geht die Kurve. */
const ARROW: readonly PropPart[] = [
  [
    'cyl',
    [0, 0.95, 0.8],
    '#ffb52e',
    [0.12, 0, 0],
    { emissive: 0.75, detail: 3, rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.25] },
  ],
];
const SPLASH: readonly PropPart[] = [
  ['ball', [0.55, 0.7, 0.55], '#ffffff', [0, 0.35, 0], { alpha: 0.85, detail: 10 }],
  ['ball', [0.4, 0.5, 0.4], '#c6f0ff', [0.1, 0.75, 0.1], { alpha: 0.85, detail: 10 }],
  ['ring', [0.95, 0.14], '#4fd66a', [0, 0.12, 0], { emissive: 0.6, detail: 22 }],
];
const RING: readonly PropPart[] = [
  ['ring', [2.9, 0.2], '#ff9fc4', [0, 0.75, 0], { ...LACK, detail: 24, rot: [Math.PI / 2] }],
];

interface Lane {
  readonly x: number;
  readonly trough: TransformNode;
  readonly goal: TransformNode;
  /** Gezeigte Neigung der Rinne. */
  tilt: number;
}

class Wasserrutsche extends KitMinigame<RutschLogic, RutschEvent> {
  private readonly view = new LaneView(3.4);
  private readonly lanes = new Map<Slot, Lane>();
  private readonly pools: Partial<
    Record<'foam' | 'arrow' | 'splash' | 'ring', NodePool<TransformNode>>
  > = {};

  constructor() {
    super(INFO, 'rutsche', RutschLogic, RutschBot);
  }

  protected async build(stage: MinigameStage, _logic: RutschLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'verfolger', POOL, { zoom: 0.92 });
    await buildArena(stage, POOL, { ort: 'bad', kulisse: true });
    this.pools.foam = await propPool(stage, 'schaum', FOAM, 20);
    this.pools.arrow = await propPool(stage, 'kurvenpfeil', ARROW, 24);
    this.pools.splash = await propPool(stage, 'spritzwasser', SPLASH, 8);
    this.pools.ring = await propPool(stage, 'roehrenring', RING, 16);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      const at = { x, y: LIFT };
      await stage.pace();
      const mid = (NEAR + FAR) / 2;
      this.lanes.set(slot, {
        ...{ x, tilt: 0 },
        trough: buildProp(stage, 'rinne', TROUGH, slot, { ...at, z: mid, slotColor }),
        goal: buildProp(stage, 'zielbogen', goalArch(2.9, 3), slot, { ...at, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RutschLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: RutschLogic) {
    const me = logic.slider(slot);
    if (!me) return undefined;
    if (me.resting) return 'Stick hoch!';
    if (logic.isOut(me)) return 'rausgeflogen';
    if (Math.abs(me.phi) > 0.8) return 'ganz am Rand!';
    return me.boost > 1 ? 'Schwung!' : undefined;
  }

  protected onEvent(event: RutschEvent, fx: Sdk.MinigameFx, logic: RutschLogic): void {
    const phi = logic.slider(event.slot)?.phi ?? 0;
    const x = (this.lanes.get(event.slot)?.x ?? 0) + phi * WIDE;
    const at = { x, y: 1, z: this.view.at(event.slot) };
    switch (event.type) {
      case 'splash':
        fx.sound('splash', { volume: 0.6, pitch: 1.3 });
        fx.burst('splash', at);
        return;
      case 'out':
        fx.sound('fall');
        fx.burst('splash', at);
        fx.shake(0.1);
        return;
      case 'back':
        fx.sound('pop', { volume: 0.5 });
        return;
      case 'tube':
        fx.sound('whoosh', { volume: 0.5, pitch: 0.7 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 3 });
    }
  }

  protected sync(dt: number, logic: RutschLogic, stage: MinigameStage): void {
    const jump = stage.ctx.testMode || dt === 0;
    this.view.update(logic.sliders, dt, jump);
    const live = { foam: new Set<number>(), arrow: new Set<number>() };
    const more = { splash: new Set<number>(), ring: new Set<number>() };
    const shown = { ...live, ...more };
    for (const slider of logic.sliders) {
      const lane = this.lanes.get(slider.slot);
      if (!lane) continue;
      const put = (kind: keyof typeof shown, id: number, at: number, side = 0) => {
        const z = this.view.place(slider.slot, at);
        if (z < NEAR || z > FAR) return null;
        const key = id * 10 + slider.slot;
        shown[kind].add(key);
        const node = this.pools[kind]?.acquire(key);
        const y = LIFT + 0.05 + side * side * RIM;
        node?.position.set(lane.x + side * WIDE, y, z);
        return node ?? null;
      };
      const from = slider.distance - 2 * FAR;
      for (let n = Math.max(0, Math.ceil(from / FOAM_GAP)); n * FOAM_GAP < from + 4 * FAR; n++) {
        put('foam', n, n * FOAM_GAP);
      }
      for (const { at, id, side } of logic.splashes) put('splash', id, at, side * R.splash.at);
      for (const [index, { bend, from: start, kind, level, to }] of logic.sections.entries()) {
        if (kind === 'roehre') {
          const rings = Math.floor((to - start) / RING_GAP);
          for (let n = 0; n <= rings; n++) put('ring', index * 8 + n, start + n * RING_GAP);
        }
        for (let n = 0; n < level; n++) {
          const arrow = put('arrow', index * 4 + n, start + (n - 1) * 1.3);
          if (!arrow) continue;
          // Die Kurve geht entgegen dem Druck: Es treibt einen nach außen.
          arrow.rotation.z = bend > 0 ? Math.PI : 0;
          arrow.position.y = LIFT + 1.5;
          arrow.position.x = lane.x;
        }
      }
      this.syncOne(slider, lane, logic, dt, jump);
    }
    this.pools.foam?.retain(shown.foam);
    this.pools.arrow?.retain(shown.arrow);
    this.pools.splash?.retain(shown.splash);
    this.pools.ring?.retain(shown.ring);
  }

  private syncOne(slider: Slider, lane: Lane, logic: RutschLogic, dt: number, jump: boolean): void {
    const { outSide, phi, slot, stick } = slider;
    const figure = this.figures.get(slot);
    if (!figure) return;
    const bend = logic.sectionAt(slider.distance)?.bend ?? 0;
    lane.tilt += (bend * 0.2 - lane.tilt) * (jump ? 1 : Math.min(1, dt * 5));
    lane.trough.rotation.z = lane.tilt;
    showAt(lane.goal, this.view.place(slot, R.course), NEAR, FAR);
    const z = this.view.at(slot);
    const out = logic.isOut(slider) && !this.over;
    if (out) {
      // In hohem Bogen hinaus, am Ende sitzt man wieder in der Rinne.
      const part = 1 - (slider.outUntil - logic.clock.time) / R.out.airS;
      const wide = Math.sin(part * Math.PI);
      figure.place(lane.x + outSide * (WIDE + wide * 0.7), z, part * 12, LIFT + RIM + wide * 2.2);
      figure.root.rotation.x = part * 9;
      figure.root.rotation.z = 0;
    } else {
      const lies = Math.max(0, stick.y);
      const y = LIFT + 0.08 + phi * phi * RIM;
      figure.place(lane.x + phi * WIDE, z - lies * 0.7, 0, y + lies * 0.25);
      // Flach auf dem Bauch, Kopf voran.
      figure.root.rotation.x = lies * 1.35;
      figure.root.rotation.z = phi * 0.6;
    }
    figure.show({ stunned: out, moving: false, dashing: stick.y > 0.3 }, dt, this.over);
  }
}

export const wasserrutsche: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Wasserrutsche(),
};
