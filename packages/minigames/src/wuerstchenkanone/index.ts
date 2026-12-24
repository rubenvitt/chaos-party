/**
 * Würstchenkanone (MG-070) – Ansicht: vier Bahnen von schräg hinten, vorn die Kanonen, hinten die
 * Kistentürme. Punkte in der Luft deuten den Anfang der Flugbahn an, Würstchen bleiben liegen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KanoneBot } from './bot.ts';
import { WUERSTCHENKANONE_INFO as INFO } from './info.ts';
import {
  KANONE_RULES as R,
  KanoneLogic,
  launchShot,
  type KanoneEvent,
  type Lane,
} from './logic.ts';

const LANES = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: 3.3, length: 11.6 });
/** Mündung in der Welt; z der Bahn wächst nach hinten. */
const BASE = -4.4;
const HINTS = 5;
const SAUSAGE = '#d2573a';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const BARREL: readonly PropPart[] = [
  ['cyl', [0.72, 0.86, 1.7], SLOT_COLOR, [0, 0, 0.4], { ...LACK, rot: [1.57] }],
  ['ring', [0.76, 0.16], '#ffd43b', [0, 0, 1.22], { ...LACK, rot: [1.57] }],
  ['ball', [0.9], SLOT_COLOR, [0, 0, -0.45], LACK],
];
const CARRIAGE: readonly PropPart[] = [
  ['box', [1, 0.3, 1.2], '#8a5a3c', [0, 0.35, 0], MATT],
  ['cyl', [0.9, 0.9, 0.2], '#6b4428', [-0.62, 0.42, 0], { ...MATT, rot: [0, 0, 1.57] }],
  ['cyl', [0.9, 0.9, 0.2], '#6b4428', [0.62, 0.42, 0], { ...MATT, rot: [0, 0, 1.57] }],
];
const crate = (color: string): readonly PropPart[] => [
  ['box', [1.5, R.crateH - 0.04, 0.9], color, [0, 0, 0], MATT],
  ['box', [1.54, 0.12, 0.94], '#8a5a3c', [0, 0.28, 0], MATT],
  ['box', [1.54, 0.12, 0.94], '#8a5a3c', [0, -0.28, 0], MATT],
];
const WURST: readonly PropPart[] = [
  ['cyl', [0.34, 0.34, 0.6], SAUSAGE, [0, 0, 0], { ...LACK, rot: [1.57] }],
  ['ball', [0.36], SAUSAGE, [0, 0, 0.3], LACK],
  ['ball', [0.36], SAUSAGE, [0, 0, -0.3], LACK],
];
/** Haufen; die Höhe 1 wird auf die Haufenhöhe gestreckt. */
const HEAP: readonly PropPart[] = [
  ['cyl', [0.42, 0.42, 1.5], SAUSAGE, [0, 0.25, -0.15], { ...LACK, rot: [0, 0, 1.57] }],
  ['cyl', [0.42, 0.42, 1.3], '#bd4a30', [0.1, 0.3, 0.2], { ...LACK, rot: [0, 0.3, 1.57] }],
  ['cyl', [0.42, 0.42, 1.2], '#e06a4a', [-0.1, 0.72, 0.02], { ...LACK, rot: [0, -0.2, 1.57] }],
];
const HINT: readonly PropPart[] = [
  ['ball', [0.2], '#ffffff', [0, 0, 0], { ...LACK, detail: 6, emissive: 0.7 }],
];

interface Rig {
  readonly x: number;
  readonly barrel: TransformNode;
  readonly tower: TransformNode;
  readonly crates: readonly TransformNode[];
  readonly hints: readonly TransformNode[];
}

class Wuerstchenkanone extends KitMinigame<KanoneLogic, KanoneEvent> {
  private readonly rigs = new Map<Slot, Rig>();
  private shots: NodePool<TransformNode> | null = null;
  private heaps: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'kanone', KanoneLogic, KanoneBot);
  }

  protected async build(stage: MinigameStage, _logic: KanoneLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', LANES, { zoom: 0.94, targetY: 1.2 });
    await buildArena(stage, LANES, { ort: 'kueche', kulisse: true });
    this.shots = await propPool(stage, 'wuerstchen', WURST, ctx.players.length * 2);
    this.heaps = await propPool(stage, 'wurstberg', HEAP, ctx.players.length * 4);
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (ctx.players.length - 1) / 2) * 3.3;
      await stage.pace();
      buildProp(stage, 'lafette', CARRIAGE, slot, { x, z: BASE });
      const tower = buildProp(stage, 'kistenturm', [], slot, { x });
      this.rigs.set(slot, {
        x,
        barrel: buildProp(stage, 'rohr', BARREL, slot, { x, y: R.muzzleY, z: BASE, slotColor }),
        tower,
        crates: Array.from({ length: R.crates }, (_, n) =>
          buildProp(stage, 'kiste', crate(n % 2 === 0 ? '#e8bf7a' : '#d6a35c'), slot * 10 + n, {
            ...{ parent: tower, y: (n + 0.5) * R.crateH },
          }),
        ),
        hints: Array.from({ length: HINTS }, (_, n) =>
          buildProp(stage, 'flugpunkt', HINT, slot * 10 + n, { x, scale: 1.1 - n * 0.12 }),
        ),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KanoneLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.fire(slot) : null;
  }

  protected override status(slot: Slot, logic: KanoneLogic) {
    const lane = logic.lane(slot);
    if (!lane) return undefined;
    if (lane.buildAt > 0) return 'neuer Turm …';
    return lane.wobble >= 0.6 ? 'wackelt schon!' : undefined;
  }

  protected onEvent(event: KanoneEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'fire') {
      const x = this.rigs.get(event.slot)?.x ?? 0;
      fx.sound('pop', { volume: 0.5, pitch: 0.7 });
      fx.burst('smoke', { x, y: 1.2, z: BASE + 1 });
      return;
    }
    const { lane, type } = event;
    const rig = this.rigs.get(lane.slot);
    if (type === 'tower' || !rig) {
      fx.sound('tick', { volume: 0.4 });
      return;
    }
    const { d, h, points, slot } = event;
    const at = { x: rig.x, y: h, z: d + BASE };
    switch (type) {
      case 'hit': {
        fx.sound('hit', { volume: 0.6 });
        fx.burst('impact', at);
        return;
      }
      case 'topple': {
        fx.sound('fall', { volume: 0.7 });
        fx.sound('coin', { pitch: 0.8 + points * 0.1 });
        fx.burst('confetti', { ...at, y: 1.5 }, this.figures.get(slot)?.player.color);
        fx.shake(0.12);
        return;
      }
      case 'neighbour':
      case 'pile': {
        fx.sound('bump', { volume: 0.3, pitch: type === 'pile' ? 1 : 1.5 });
        const z = type === 'pile' ? at.z : lane.towerD - 0.7 + BASE;
        fx.burst('dust', { ...at, z }, SAUSAGE);
      }
    }
  }

  protected sync(dt: number, logic: KanoneLogic): void {
    const live = new Set<number>();
    for (const { d, h, id, slot, vd, vh } of logic.shots) {
      live.add(id);
      const node = this.shots?.acquire(id);
      node?.position.set(this.rigs.get(slot)?.x ?? 0, h, d + BASE);
      node?.rotation.set(-Math.atan2(vh, vd), 0, 0);
    }
    this.shots?.retain(live);
    const heaps = new Set<number>();
    for (const lane of logic.lanes) {
      this.syncLane(lane, logic.clock.time, dt);
      const x = this.rigs.get(lane.slot)?.x ?? 0;
      for (const [cell, height] of lane.piles.entries()) {
        if (height <= 0) continue;
        const key = lane.slot * 100 + cell;
        heaps.add(key);
        const node = this.heaps?.acquire(key);
        node?.position.set(x, 0, (cell + 0.5) * R.cell + BASE);
        node?.scaling.set(1, height, 1);
      }
    }
    this.heaps?.retain(heaps);
  }

  private syncLane(lane: Lane, now: number, dt: number): void {
    const rig = this.rigs.get(lane.slot);
    const figure = this.figures.get(lane.slot);
    if (!rig || !figure) return;
    const { barrel, crates, hints, tower, x } = rig;
    const kick = Math.max(0, lane.readyAt - now - R.restS + 0.2) / 0.2;
    barrel.rotation.x = (-lane.deg * Math.PI) / 180;
    barrel.position.z = BASE - kick * 0.25;
    tower.position.z = lane.towerD + BASE;
    tower.rotation.z = Math.sin(now * (4 + lane.wobble * 8)) * lane.wobble * 0.09;
    for (const [n, node] of crates.entries()) node.setEnabled(n < lane.crates);
    for (const [n, hint] of hints.entries()) {
      const { d, h, vd, vh } = launchShot(lane.deg);
      const t = 0.17 + n * 0.09;
      hint.setEnabled(!this.over);
      hint.position.set(x, h + vh * t - (R.gravity * t * t) / 2, d + vd * t + BASE);
    }
    figure.place(x, BASE - 1.3, this.over ? Math.PI : 0);
    figure.show({ stunned: false, moving: false, dashing: kick > 0 }, dt, this.over);
  }
}

export const wuerstchenkanone: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Wuerstchenkanone(),
};
