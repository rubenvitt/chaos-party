/**
 * Der Boden ist Brei (MG-016) – Ansicht: Küchenboden schräg von vorn. Vor der Flut blubbert es,
 * dann steigt der Grießbrei. Knöpfe auf den Kissen zeigen, wie viele Figuren sie tragen; ein
 * überladenes wackelt und versinkt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, heartsText, hopHeight, isMoving, polar } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BreiBot } from './bot.ts';
import { BODEN_IST_BREI_INFO as INFO } from './info.ts';
import { BREI_RULES as R, BreiLogic, type BreiEvent, type Cushion, type Hopper } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.5, halfZ: R.halfZ + 0.5 });
const PORRIDGE = '#f6dfa4';
const HIGH = 0.42;
const LOW = -0.12;
const MATT = { finish: 'matt', detail: 24 } as const;

/** Fliesen im Schachbrett. */
const TILES: readonly PropPart[] = Array.from({ length: 40 }, (_, n): PropPart => {
  const [col, row] = [n % 8, Math.floor(n / 8)];
  const [w, d] = [(R.halfX * 2 + 1.4) / 8, (R.halfZ * 2 + 1.4) / 5];
  const color = (col + row) % 2 === 0 ? '#fdf6e8' : '#8ecbe6';
  return ['box', [w, 0.04, d], color, [(col - 3.5) * w, 0.02, (row - 2) * d], MATT];
});
/** Breifläche: Oberkante bei y = 0, wird angehoben. */
const FLOOD: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 1.5, 0.3, R.halfZ * 2 + 1.5], PORRIDGE, [0, -0.15, 0], { emissive: 0.12 }],
  ...Array.from({ length: 12 }, (_, n): PropPart => {
    const at = [((n * 5.3) % 13) - 6.5, -0.02, ((n * 3.1) % 8) - 4];
    const color = n % 3 === 0 ? '#c98148' : '#fff1c9';
    return ['ball', [1.1 + (n % 4) * 0.3, 0.12, 0.8], color, at, MATT];
  }),
];
const BUBBLE: readonly PropPart[] = [
  ['ball', [0.5], '#ffeeb8', [], { finish: 'glanz', emissive: 0.15, detail: 12 }],
];
/** Kissen mit Keder und so vielen Knöpfen, wie es Figuren trägt. */
const cushion = (radius: number, holds: number, body: string, trim: string) => {
  const d = radius * 2;
  return [
    ['ball', [d, 0.62, d], body, [0, 0.3, 0], MATT],
    ['ring', [d * 0.96, 0.13], trim, [0, 0.3, 0], { detail: 32 }],
    ...Array.from({ length: holds }, (_, n): PropPart => {
      const x = (n - (holds - 1) / 2) * 0.7;
      return ['cyl', [0.36, 0.36, 0.08], '#ffffff', [x, 0.6, 0], { finish: 'lack', detail: 16 }];
    }),
    ...[0, 1, 2, 3].map((n): PropPart => {
      const { x, z } = polar(n * (Math.PI / 2) + Math.PI / 4, radius * 0.95);
      return ['ball', [0.24], trim, [x, 0.3, z], { detail: 10 }];
    }),
  ] satisfies readonly PropPart[];
};
const SUGAR: readonly PropPart[] = [
  ['box', [0.46, 0.46, 0.46], '#ffffff', [0, 0.25, 0], { emissive: 0.35, rot: [0, 0.6] }],
  ['ring', [0.95, 0.07], '#ff9fc4', [0, 0.06, 0], { emissive: 0.5, detail: 24 }],
];

class BodenIstBrei extends KitMinigame<BreiLogic, BreiEvent> {
  private flood: TransformNode | null = null;
  private level = LOW;
  private pools: Record<'small' | 'big' | 'bubble' | 'sugar', NodePool<TransformNode>> | null =
    null;

  constructor() {
    super(INFO, 'brei', BreiLogic, BreiBot);
  }

  protected async build(stage: MinigameStage, _logic: BreiLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.74 });
    await buildArena(stage, ARENA, { ort: 'kueche', kulisse: true });
    buildParts(stage, stage.node('fliesen'), TILES, 'fliesen', 0);
    await stage.pace();
    this.flood = buildProp(stage, 'brei', FLOOD, 0, { y: LOW });
    const { small, big } = R;
    this.pools = {
      small: await propPool(
        stage,
        'kissen-klein',
        cushion(small.radius, small.holds, '#ff8a5c', '#d1453b'),
        4,
      ),
      big: await propPool(
        stage,
        'kissen-gross',
        cushion(big.radius, big.holds, '#7c6cf0', '#ffd43b'),
        3,
      ),
      bubble: await propPool(stage, 'breiblase', BUBBLE, 10),
      sugar: await propPool(stage, 'zuckerwuerfel', SUGAR, 6),
    };
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BreiLogic): BreiEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.leap(slot) : null;
  }

  protected override status(slot: Slot, logic: BreiLogic) {
    const who = logic.hopper(slot);
    return !who || who.hearts <= 0 ? 'raus' : heartsText(who);
  }

  protected override banner(logic: BreiLogic) {
    if (logic.flooded) return 'Der Boden ist Brei!';
    return logic.warned ? 'Es blubbert …' : undefined;
  }

  protected onEvent(event: BreiEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'warn': {
        fx.sound('tick', { pitch: 0.8 });
        return;
      }
      case 'flood': {
        fx.sound('splash');
        fx.shake(0.25);
        return;
      }
      case 'ebb':
        return;
      case 'cushions': {
        fx.sound('pop', { pitch: 0.8 });
        return;
      }
      case 'leap': {
        fx.sound('whoosh', { volume: 0.4 });
        return;
      }
      case 'over': {
        fx.sound('bump', { pitch: 0.7 });
        return;
      }
      case 'sunk': {
        fx.sound('fall');
        fx.burst('splash', { x: event.cushion.x, y: 0.6, z: event.cushion.z }, PORRIDGE);
        return;
      }
      case 'sugar': {
        fx.sound('coin');
        fx.burst('sparkle', { x: event.who.x, y: 1, z: event.who.z });
        return;
      }
      case 'burn': {
        fx.sound(event.who.hearts > 0 ? 'hit' : 'lose');
        fx.burst('smoke', { x: event.who.x, y: 0.8, z: event.who.z });
      }
    }
  }

  protected sync(dt: number, logic: BreiLogic): void {
    const now = logic.clock.time;
    this.level += ((logic.flooded ? HIGH : LOW) - this.level) * Math.min(1, dt * 6);
    this.flood?.position.set(0, this.level + Math.sin(now * 2.4) * 0.02, 0);
    const { pools } = this;
    if (pools) for (const pool of Object.values(pools)) pool.releaseAll();
    for (const item of logic.cushions) this.syncCushion(item, logic, now);
    for (const { id, x, z } of logic.sugars) {
      const node = pools?.sugar.acquire(id);
      node?.position.set(x, 0.05 + Math.abs(Math.sin(now * 3 + id)) * 0.12, z);
    }
    // Blasen: vor der Flut kommen sie aus dem Boden, in der Flut platzen sie an der Oberfläche.
    for (let n = 0; n < (logic.warned && !this.over ? 10 : 0); n++) {
      const p = (now * 1.3 + n * 0.37) % 1;
      const turn = Math.floor(now * 1.3 + n * 0.37);
      const x = ((n * n * 4.7 + turn * 2.9) % (R.halfX * 2)) - R.halfX;
      const z = ((n * 5.3 + turn * 3.7) % (R.halfZ * 2)) - R.halfZ;
      const bubble = pools?.bubble.acquire(n);
      bubble?.position.set(x, Math.max(0.05, this.level), z);
      bubble?.scaling.setAll(0.4 + p * 1.1);
    }
    for (const who of logic.hoppers) this.syncHopper(who, logic, now, dt);
  }

  private syncCushion(item: Cushion, logic: BreiLogic, now: number): void {
    const node = this.pools?.[item.holds > 1 ? 'big' : 'small'].acquire(item.id);
    const over = logic.flooded && item.load > item.holds;
    const shake = over ? Math.sin(now * 38) * 0.08 : 0;
    node?.position.set(item.x + shake, this.cushionY(item), item.z);
    node?.scaling.setAll(Math.min(1, (now - item.bornAt) / 0.25 + 0.05));
  }

  /** Kissen schwimmen auf dem Brei und sinken mit der Last. */
  private cushionY({ sunk }: Cushion): number {
    return Math.max(0, this.level - 0.12) - sunk * 0.75;
  }

  private syncHopper(who: Hopper, logic: BreiLogic, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    if (who.hearts <= 0) {
      // Raus: sitzt hinten am Rand auf dem Trockenen.
      figure?.place((who.slot - 2.5) * 1.8, R.halfZ + 1.9, Math.PI);
      figure?.show({ stunned: false, moving: false }, dt, true);
      if (!this.over) figure?.anim.play('sad');
      return;
    }
    const cushion = logic.cushionAt(who);
    const wade = logic.flooded ? this.level - 0.4 : 0;
    const ground = cushion ? this.cushionY(cushion) + 0.58 : Math.max(0, wade);
    figure?.place(who.x, who.z, who.heading, ground + hopHeight(who, now, R.leapHeight));
    figure?.show({ stunned: !logic.isDry(who), moving: isMoving(who) }, dt, this.over);
  }
}

export const bodenIstBrei: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BodenIstBrei(),
};
