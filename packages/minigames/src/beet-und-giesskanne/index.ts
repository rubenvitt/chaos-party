/**
 * Beet und Gießkanne (MG-129) – Ansicht: Acker schräg von vorn mit Teich in der Mitte. Jedes Beet
 * trägt die Platte des Slots, darauf eine Blüte in Symbolform, die mit jeder Stufe wächst. Nasse
 * Erde ist dunkel, Hasen hoppeln vom Rand herein. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  SlotPools,
  TerritoryView,
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  mix,
  propPool,
  symbolPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { GiessBot } from './bot.ts';
import { BEET_UND_GIESSKANNE_INFO as INFO } from './info.ts';
import {
  ACKER,
  BEET_ARENA as ARENA,
  BEET_RULES as R,
  BeetLogic,
  POND,
  type BeetEvent,
} from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
/** Größe und Höhe der Blüte je Stufe (leer, Keim, Blüte, Riesenblume). */
const BLOOMS = [
  [0, 0],
  [0.45, 0.14],
  [0.95, 0.4],
  [1.5, 0.65],
] as const;

const WATER: readonly PropPart[] = [
  [
    'cyl',
    [R.pondRadius * 2 + 0.5, R.pondRadius * 2 + 0.7, 0.14],
    '#b7bec7',
    [0, 0.07, 0],
    { ...MATT, detail: 32 },
  ],
  [
    'cyl',
    [R.pondRadius * 2, R.pondRadius * 2, 0.06],
    '#3d9be0',
    [0, 0.14, 0],
    { finish: 'glanz', detail: 32 },
  ],
  ['disc', [0.6], '#4f9a3a', [0.5, 0.2, 0.3], { detail: 16 }],
  ['ball', [0.2], '#ff9fc4', [0.5, 0.26, 0.3], MATT],
];
const WET: readonly PropPart[] = [
  ['box', [1, 0.03, 1], '#4a2f1c', [0, 0.03, 0], { finish: 'glanz' }],
];
const RABBIT: readonly PropPart[] = [
  ['ball', [0.5, 0.5, 0.72], '#e9dfd2', [0, 0.32, 0], MATT],
  ['ball', [0.4, 0.4, 0.4], '#e9dfd2', [0, 0.62, 0.32], MATT],
  ['ball', [0.24], '#ffffff', [0, 0.36, -0.36], MATT],
  ...[-1, 1].flatMap((side): PropPart[] => [
    [
      'ball',
      [0.13, 0.6, 0.1],
      '#e9dfd2',
      [side * 0.11, 1, 0.24],
      { ...MATT, rot: [-0.25, 0, side * -0.15] },
    ],
    ['ball', [0.07], '#22222a', [side * 0.12, 0.68, 0.48], MATT],
  ]),
];

class BeetUndGiesskanne extends KitMinigame<BeetLogic, BeetEvent> {
  private beds: TerritoryView | null = null;
  private blooms: SlotPools | null = null;
  private wet: NodePool<TransformNode> | null = null;
  private rabbits: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'beet', BeetLogic, GiessBot);
  }

  protected async build(stage: MinigameStage, _logic: BeetLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.84 });
    await buildArena(stage, ARENA, { ort: 'garten', kulisse: true });
    buildProp(stage, 'teich', WATER, 0, POND);
    const { players } = ctx;
    const cells = ACKER.where(() => true).map((cell) => ACKER.center(cell));
    this.beds = await TerritoryView.create(stage, {
      role: 'beet',
      cells,
      players,
      y: 0.06,
      size: 0.9,
      warm: 26,
    });
    const flower = { radius: 0.3, depth: 0.22, lying: true, emissive: 0.3 };
    this.blooms = await SlotPools.create(players, (player) =>
      symbolPool(
        stage,
        'bluete',
        { ...player, color: mix(player.color, '#ffffff', 0.4) },
        flower,
        26,
      ),
    );
    this.wet = await mergedPool(stage, 'nasse-erde', WET, 24);
    this.rabbits = await propPool(stage, 'hase', RABBIT, 3);
    for (const player of players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BeetLogic): BeetEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.plant(slot) : logic.pour(slot);
  }

  protected override status(slot: Slot, logic: BeetLogic) {
    const can = logic.gardener(slot)?.can ?? 0;
    return can === 0 ? 'Kanne leer!' : `Kanne ${can} von ${R.can}`;
  }

  protected override banner(logic: BeetLogic) {
    return logic.rabbits.some((rabbit) => !rabbit.leaving) ? 'Hasen im Beet!' : undefined;
  }

  protected onEvent(event: BeetEvent, fx: Sdk.MinigameFx): void {
    const color = 'slot' in event ? this.figures.get(event.slot)?.player.color : undefined;
    switch (event.type) {
      case 'plant':
        fx.sound('pop', { volume: 0.4 });
        return;
      case 'pour':
        fx.sound('splash', { volume: 0.4, pitch: 1.4 });
        fx.burst('splash', { x: event.at.x, y: 0.5, z: event.at.z }, '#7cc4f0');
        return;
      case 'empty':
        fx.sound('buzz', { volume: 0.3 });
        return;
      case 'refill':
        if (event.full) fx.sound('tick', { volume: 0.5, pitch: 1.4 });
        return;
      case 'bloom': {
        const { x, z } = ACKER.center(event.cell);
        fx.sound(event.stage === 3 ? 'coin' : 'tick', { volume: 0.4 });
        fx.burst(event.stage === 3 ? 'stars' : 'sparkle', { x, y: 0.8, z }, color);
        return;
      }
      case 'rabbit':
        fx.sound('bump', { volume: 0.4, pitch: 1.5 });
        return;
      case 'bite': {
        const { x, z } = ACKER.center(event.cell);
        fx.sound('hit', { volume: 0.35, pitch: 1.5 });
        fx.burst('dust', { x, y: 0.4, z }, color);
        return;
      }
      case 'scared':
        fx.sound('whoosh', { volume: 0.6 });
        fx.burst('dust', { x: event.at.x, y: 0.4, z: event.at.z });
    }
  }

  protected sync(dt: number, logic: BeetLogic): void {
    const now = logic.clock.time;
    this.beds?.sync(logic.beds.owners);
    this.blooms?.recycle();
    this.wet?.recycle();
    for (const [cell, owner] of logic.beds.owners.entries()) {
      if (owner === 0) continue;
      const { x, z } = ACKER.center(cell);
      const [size, height] = BLOOMS[logic.stages[cell] ?? 0];
      const growing = logic.growAt[cell] !== null;
      const bloom = this.blooms?.acquire(owner, cell);
      bloom?.position.set(x, height, z);
      bloom?.scaling.setAll(size * (growing ? 1 + Math.sin(now * 7 + cell) * 0.08 : 1));
      if (growing) this.wet?.acquire(cell).position.set(x, 0, z);
    }
    this.blooms?.sweep();
    this.wet?.sweep();
    this.rabbits?.recycle();
    for (const { id, x, z, heading, biteAt } of logic.rabbits) {
      const node = this.rabbits?.acquire(id);
      const munches = biteAt !== null;
      node?.position.set(x, munches ? 0 : Math.abs(Math.sin(now * 11 + id)) * 0.35, z);
      node?.rotation.set(munches ? 0.25 + Math.sin(now * 30) * 0.08 : 0, heading, 0);
    }
    this.rabbits?.sweep();
    for (const gardener of logic.gardeners) {
      const figure = this.figures.get(gardener.slot);
      figure?.place(gardener.x, gardener.z, gardener.heading);
      figure?.show(walkerFigureState(gardener, now), dt, this.over);
    }
  }
}

export const beetUndGiesskanne: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BeetUndGiesskanne(),
};
