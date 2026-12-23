/**
 * Beeren-Rally (MG-006) – Ansicht: Gartenstrecke schräg von vorn, rechts die Hecke mit Beeren,
 * links je ein Korb (Requisit `sammelkorb`, Band in Slot-Farbe) als Nest mit wachsendem Vorrat.
 * Jede Figur trägt einen Rückenkorb; geworfene Beeren hinterlassen lila Matschflecken.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arcPosition, arenaLayout, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  NodePool,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  placeProp,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RallyBot } from './bot.ts';
import { BEEREN_RALLY_INFO as INFO } from './info.ts';
import { RALLY_RULES as R, RallyLogic, type RallyEvent, type Runner } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.5, halfZ: R.halfZ + 0.6 });
const BERRY = '#6a3fc4';
const MATT = { finish: 'matt', detail: 10 } as const;
const SHINY = { finish: 'lack', detail: 10 } as const;
const NEST_SCALE = 1.9;

/** Hecke am rechten Rand mit Beeren und einem hellen Pflückstreifen davor. */
const HEDGE: readonly PropPart[] = [
  ['box', [2.2, 0.03, R.halfZ * 2], '#b7e08a', [R.bushX + 1.1, 0.02, 0], { finish: 'matt' }],
  ...Array.from({ length: 7 }, (_, n): PropPart => {
    const color = n % 2 === 0 ? '#3f8a32' : '#4f9a3a';
    const at = [R.halfX + 0.7, 0.8, (n - 3) * 1.15];
    return ['ball', [1.7, 2 + (n % 3) * 0.2, 1.6], color, at, MATT];
  }),
  ...Array.from({ length: 24 }, (_, n): PropPart => {
    const z = ((n * 0.37) % 1) * 7.4 - 3.7;
    return ['ball', [0.26], BERRY, [R.halfX - 0.12, 0.4 + ((n * 7) % 10) * 0.13, z], SHINY];
  }),
];
const BASKET: readonly PropPart[] = [
  ['cyl', [0.66, 0.5, 0.45], '#c98b4f', [0, 0, 0], { finish: 'matt', detail: 14 }],
  ['ring', [0.66, 0.09], SLOT_COLOR, [0, 0.2, 0], { detail: 20 }],
];
/** Beerenhaufen (Höhe 1, wird in y gestreckt). */
const HEAP: readonly PropPart[] = [
  [0, 0.75, 0],
  [0.16, 0.45, 0.1],
  [-0.15, 0.45, 0.1],
  [0.02, 0.45, -0.17],
  [0.18, 0.15, -0.12],
  [-0.17, 0.15, -0.1],
  [0, 0.15, 0.2],
].map((at) => ['ball', [0.3, 0.45, 0.3], BERRY, at, SHINY] as const);
const FLYING: readonly PropPart[] = [['ball', [0.34], BERRY, [], SHINY]];
const SPLAT: readonly PropPart[] = [
  ['disc', [2], '#8a5bd6', [0, 0.05, 0], { alpha: 0.9, detail: 24 }],
  ...[0, 1, 2, 3, 4].map((n): PropPart => {
    const a = n * 1.26;
    const at = [Math.cos(a) * 0.95, 0.045, Math.sin(a) * 0.95];
    return ['disc', [0.5 + (n % 2) * 0.25], '#8a5bd6', at, { alpha: 0.9, detail: 14 }];
  }),
];

interface Gear {
  readonly basket: TransformNode;
  readonly heap: TransformNode;
  readonly stock: TransformNode;
}

class BeerenRally extends KitMinigame<RallyLogic, RallyEvent> {
  private readonly gear = new Map<Slot, Gear>();
  private splats: NodePool<TransformNode> | null = null;
  private berries: NodePool<TransformNode> | null = null;
  /** Abwurfstelle je Fleck (für die Flugbahn). */
  private readonly origins = new Map<number, { x: number; y: number; z: number }>();

  constructor() {
    super(INFO, 'rally', RallyLogic, RallyBot);
  }

  protected async build(stage: MinigameStage, logic: RallyLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.72, targetY: 0.6 });
    await buildArena(stage, ARENA, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('hecke'), HEDGE, 'hecke', 0);
    await stage.pace();
    this.splats = new NodePool(() => buildProp(stage, 'matschfleck', SPLAT, stage.count));
    this.berries = new NodePool(() => buildProp(stage, 'beere', FLYING, stage.count));
    await this.splats.warm(stage, 4);
    await this.berries.warm(stage, 2);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const nest = logic.runner(slot)?.nest ?? { x: 0, z: 0 };
      const spot = { x: nest.x - 0.75, z: nest.z };
      placeProp(stage, 'sammelkorb', {
        role: 'nest',
        key: slot,
        ...spot,
        scale: NEST_SCALE,
        slotColor,
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
      this.gear.set(slot, {
        basket: buildProp(stage, 'rueckenkorb', BASKET, slot, { slotColor }),
        heap: buildProp(stage, 'korbbeeren', HEAP, slot, { hidden: true }),
        stock: buildProp(stage, 'nestbeeren', HEAP, slot, { ...spot, y: 0.3, scale: 1.7 }),
      });
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RallyLogic): RallyEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    if (input.type !== 'press') return null;
    if (input.button === 'a') return logic.throwBerry(slot);
    if (this.ctx) for (const event of logic.empty(slot)) this.onEvent(event, this.ctx.fx);
    return null;
  }

  protected override status(slot: Slot, logic: RallyLogic) {
    const who = logic.runner(slot);
    if (!who || who.basket === 0) return undefined;
    return logic.atNest(who) ? 'B: ausleeren!' : `Korb ${who.basket}/${R.capacity}`;
  }

  protected override banner(logic: RallyLogic) {
    const close = logic.board.entries().some((entry) => entry.score >= R.goal - R.capacity);
    return close ? `Endspurt: ${R.goal} gewinnt!` : undefined;
  }

  protected onEvent(event: RallyEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'pick':
      case 'full': {
        fx.sound(event.type === 'full' ? 'tick' : 'pop', { volume: 0.4 });
        return;
      }
      case 'throw':
        this.origins.set(event.splat.id, { x: event.who.x, y: 1.2, z: event.who.z });
        {
          fx.sound('whoosh', { volume: 0.7 });
          return;
        }
      case 'splat': {
        const { x, z } = event.splat.shape;
        this.origins.delete(event.splat.id);
        fx.sound('splash', { volume: 0.7 });
        fx.burst('splash', { x, y: 0.2, z }, BERRY);
        return;
      }
      case 'slip':
        fx.sound('fall');
        {
          fx.shake(0.12);
          return;
        }
      case 'empty':
        fx.sound('coin', { pitch: 0.8 + event.berries / 16 });
        {
          fx.burst('sparkle', { x: event.who.nest.x, y: 1, z: event.who.nest.z }, BERRY);
          return;
        }
      case 'won': {
        fx.sound('score');
        return;
      }
    }
  }

  protected sync(dt: number, logic: RallyLogic): void {
    const now = logic.clock.time;
    this.splats?.releaseAll();
    this.berries?.releaseAll();
    for (const { id, shape, phase, warnAt, activeAt, overAt } of logic.splats.hazards) {
      if (phase === 'warn') {
        const from = this.origins.get(id) ?? { ...shape, y: 0 };
        const at = arcPosition(from, shape, (now - warnAt) / (activeAt - warnAt), 1.4);
        this.berries?.acquire(id).position.set(at.x, at.y, at.z);
        continue;
      }
      const node = this.splats?.acquire(id);
      node?.position.set(shape.x, 0, shape.z);
      node?.scaling.setAll(R.splatRadius * Math.min(1, (overAt - now) * 2 + 0.1));
    }
    for (const who of logic.runners) this.syncRunner(who, logic, now, dt);
  }

  private syncRunner(who: Runner, logic: RallyLogic, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    const gear = this.gear.get(who.slot);
    figure?.place(who.x, who.z, who.heading);
    figure?.show(walkerFigureState(who, now), dt, this.over);
    if (!gear) return;
    const [x, z] = [who.x - Math.sin(who.heading) * 0.5, who.z - Math.cos(who.heading) * 0.5];
    gear.basket.position.set(x, 0.95, z);
    gear.heap.position.set(x, 1.05, z);
    gear.heap.setEnabled(who.basket > 0);
    gear.heap.scaling.y = 0.2 + (who.basket / R.capacity) * 0.8;
    const stock = logic.board.get(who.slot);
    gear.stock.setEnabled(stock > 0);
    gear.stock.scaling.y = 1.7 * (0.15 + Math.min(1, stock / R.goal) * 0.85);
  }
}

export const beerenRally: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BeerenRally(),
};
