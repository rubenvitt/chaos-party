/**
 * Popcorn-Topf (MG-047) – Ansicht: ein großer Topf auf dem Herd wirft Körner in hohem Bogen zu
 * vier Körben mit Klappdeckel. Was offen im Korb liegt, wächst als Haufen; Kohle qualmt.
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
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PopcornBot } from './bot.ts';
import { POPCORN_TOPF_INFO as INFO } from './info.ts';
import {
  POPCORN_RULES as R,
  PopcornLogic,
  type Basket,
  type Kernel,
  type KernelKind,
  type PopcornEvent,
} from './logic.ts';

const KITCHEN = arenaLayout({ form: 'eckig', halfX: 5.8, halfZ: 4 });
const LANE = 2.8;
/** Topf hinten, Körbe vorn; Höhe der Öffnungen. */
const POT = { y: 2, z: 2.6 } as const;
const BASKET = { y: 0.85, z: -2.4 } as const;
const GOLD = '#ffc21f';
const COAL = '#2b2426';
const MATT = { finish: 'matt', detail: 10 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

const STOVE: readonly PropPart[] = [
  ['box', [4.4, 0.7, 2.2], '#f2f2f2', [0, 0.35, POT.z], LACK],
  ['box', [4.5, 0.1, 2.3], '#454b5c', [0, 0.74, POT.z], LACK],
  ['cyl', [2.5, 2.2, 1.2], '#e0554a', [0, 1.4, POT.z], { finish: 'metall', detail: 32 }],
  ['ring', [2.5, 0.16], '#ffe1dc', [0, 2, POT.z], { finish: 'metall', detail: 32 }],
  ['disc', [2.3], '#ffe9a8', [0, 1.94, POT.z], { detail: 32 }],
  ['ring', [0.5, 0.14], '#454b5c', [-1.45, 1.6, POT.z], LACK],
  ['ring', [0.5, 0.14], '#454b5c', [1.45, 1.6, POT.z], LACK],
];
const puff = (main: string, accent: string): readonly PropPart[] => [
  ['ball', [0.36], main, [0, 0, 0], MATT],
  ['ball', [0.3], main, [0.18, 0.1, 0.05], MATT],
  ['ball', [0.28], main, [-0.16, 0.12, 0.06], MATT],
  ['ball', [0.2], accent, [0, -0.14, -0.08], MATT],
];
const KERNELS: Record<KernelKind, readonly PropPart[]> = {
  gut: puff('#fff6da', '#e8a83a'),
  gold: [
    ...puff(GOLD, '#fff3b0'),
    ['ring', [0.9, 0.07], '#fff3b0', [0, 0.03, 0], { ...LACK, emissive: 0.8 }],
  ],
  // Kantig statt rund, damit man Kohle auch ohne Farbe erkennt.
  kohle: [
    ['box', [0.46], COAL, [0, 0, 0], { finish: 'matt', rot: [0.5, 0.4, 0.2] }],
    ['box', [0.34], '#4a3b3b', [0.16, 0.16, 0], { finish: 'matt', rot: [0.2, 0.9, 0.6] }],
    ['ball', [0.2], '#ff5a1f', [-0.12, 0.08, -0.22], { emissive: 0.9, detail: 8 }],
  ],
};
const BASKET_PARTS: readonly PropPart[] = [
  ['cyl', [1.5, 1.15, 0.8], '#ffffff', [0, 0.4, 0], LACK],
  ['ring', [1.5, 0.16], SLOT_COLOR, [0, 0.8, 0], LACK],
  ['cyl', [1.36, 1.24, 0.26], SLOT_COLOR, [0, 0.4, 0], { ...LACK, scale: [1.06, 1, 1.06] }],
];
/** Deckel mit Gelenk an der Rückseite (Drehpunkt = Ursprung). */
const LID: readonly PropPart[] = [
  ['cyl', [1.6, 1.6, 0.12], SLOT_COLOR, [0, 0.06, -0.78], LACK],
  ['ball', [0.26], '#ffffff', [0, 0.2, -0.78], LACK],
];
const HEAP: readonly PropPart[] = [
  [0, 0, 0.5],
  [0.34, 0.1, 0.44],
  [-0.34, 0.12, 0.46],
  [0.12, -0.36, 0.46],
  [-0.16, 0.38, 0.42],
  [0.3, -0.2, 0.36],
].map(([x = 0, z = 0, size = 0.4], n): PropPart => {
  return ['ball', [size], n % 3 === 1 ? '#ffdf94' : '#fff6da', [x, n === 0 ? 0.2 : 0.06, z], MATT];
});

type Station = Record<'lid' | 'heap', TransformNode> & { readonly x: number };

class PopcornTopf extends KitMinigame<PopcornLogic, PopcornEvent> {
  private pools: Record<KernelKind, NodePool<TransformNode>> | null = null;
  private readonly stations = new Map<Slot, Station>();

  constructor() {
    super(INFO, 'popcorn', PopcornLogic, PopcornBot);
  }

  protected async build(stage: MinigameStage, _logic: PopcornLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', KITCHEN, { zoom: 0.86 });
    await buildArena(stage, KITCHEN, { ort: 'kueche', kulisse: true });
    buildParts(stage, stage.node('herd'), STOVE, 'herd', 0);
    const count = ctx.players.length;
    this.pools = {
      gut: await propPool(stage, 'popcorn', KERNELS.gut, count * 5),
      gold: await propPool(stage, 'goldkorn', KERNELS.gold, count * 2),
      kohle: await propPool(stage, 'kohlekorn', KERNELS.kohle, count * 2),
    };
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'korb', BASKET_PARTS, slot, { x, z: BASKET.z, slotColor });
      const hinge = { x, y: 0.84, z: BASKET.z + 0.78, slotColor };
      this.stations.set(slot, {
        x,
        lid: buildProp(stage, 'korbdeckel', LID, slot, hinge),
        heap: buildProp(stage, 'korbinhalt', HEAP, slot, { x, y: 0.8, z: BASKET.z, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PopcornLogic): PopcornEvent | null {
    if (input.type === 'press' && input.button === 'a') return logic.open(slot);
    return input.type === 'release' && input.button === 'a' ? logic.close(slot) : null;
  }

  protected override status(slot: Slot, logic: PopcornLogic) {
    const basket = logic.basket(slot);
    if (!basket) return undefined;
    if (logic.clock.time < basket.smokeUntil) return 'verkohlt!';
    return basket.loose > 0 ? `${String(basket.loose)} im Korb` : undefined;
  }

  protected onEvent(event: PopcornEvent, fx: Sdk.MinigameFx): void {
    const at = { x: this.stations.get(event.slot)?.x ?? 0, y: 1.2, z: BASKET.z };
    switch (event.type) {
      case 'pop': {
        const burnt = event.kind === 'kohle';
        fx.sound('pop', { volume: 0.25, pitch: burnt ? 0.6 : 1.2 });
        return;
      }
      case 'catch': {
        fx.sound(event.kind === 'gold' ? 'coin' : 'tick', { volume: 0.4 });
        if (event.kind === 'gold') fx.burst('sparkle', at, GOLD);
        return;
      }
      case 'bounce': {
        fx.sound('tick', { volume: 0.15, pitch: 0.6 });
        return;
      }
      case 'smoke': {
        fx.sound('fall', { volume: 0.5 });
        fx.burst('smoke', at, COAL);
        return;
      }
      case 'bank': {
        const amount = event.amount ?? 1;
        fx.sound('score', { volume: 0.4, pitch: 0.9 + Math.min(8, amount) * 0.07 });
        if (amount >= R.bonusFrom) fx.burst('stars', at);
      }
    }
  }

  protected sync(dt: number, logic: PopcornLogic): void {
    const now = logic.clock.time;
    const live = { gut: new Set<number>(), gold: new Set<number>(), kohle: new Set<number>() };
    for (const kernel of logic.kernels) {
      if (kernel.popAt > now || this.over) continue;
      live[kernel.kind].add(kernel.id);
      const node = this.pools?.[kernel.kind].acquire(kernel.id);
      if (node) this.syncKernel(node, kernel, now);
    }
    for (const kind of ['gut', 'gold', 'kohle'] as const) this.pools?.[kind].retain(live[kind]);
    for (const basket of logic.baskets) this.syncBasket(basket, logic, dt);
  }

  private syncKernel(node: TransformNode, kernel: Kernel, now: number): void {
    const share = Math.min(1, (now - kernel.popAt) / R.flightS);
    const x = (this.stations.get(kernel.slot)?.x ?? 0) * share;
    const y = POT.y + (BASKET.y - POT.y) * share + Math.sin(share * Math.PI) * 2.3;
    node.position.set(x, y, POT.z + (BASKET.z - POT.z) * share);
    node.rotation.set(share * 7, kernel.id, 0);
  }

  private syncBasket(basket: Basket, logic: PopcornLogic, dt: number): void {
    const now = logic.clock.time;
    const station = this.stations.get(basket.slot);
    if (!station) return;
    const { x, lid, heap } = station;
    const goal = logic.isOpen(basket) ? 1.9 : 0;
    lid.rotation.x += (goal - lid.rotation.x) * (this.ctx?.testMode ? 1 : Math.min(1, dt * 22));
    heap.setEnabled(basket.loose > 0);
    heap.scaling.setAll(0.55 + Math.min(10, basket.loose) * 0.06);
    const figure = this.figures.get(basket.slot);
    figure?.place(x + 1.15, BASKET.z + 0.1, Math.PI + 0.3);
    figure?.show({ stunned: now < basket.smokeUntil, moving: false }, dt, this.over);
  }
}

export const popcornTopf: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PopcornTopf(),
};
