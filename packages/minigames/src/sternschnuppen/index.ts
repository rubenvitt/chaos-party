/**
 * Sternschnuppen (MG-010) – Ansicht: Dachboden von oben, das Dach ist offen. Schatten wachsen, wo
 * ein Stern einschlägt; Funken hüpfen im Bogen, ein Ring zeigt den Landepunkt. Je mehr ein Funke
 * noch wert ist, desto größer ist er.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  NodePool,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SternBot } from './bot.ts';
import { STERNSCHNUPPEN_INFO as INFO } from './info.ts';
import { STERN_RULES as R, SternLogic, type SternEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.4, halfZ: R.halfZ + 0.4 });
const HOT = '#ff8a1f';
const SPARK = '#ffe14d';

/** Dielen im Mondlicht: dunkel, damit Funken und Landeringe leuchten. */
const PLANKS: readonly PropPart[] = Array.from({ length: 8 }, (_, n): PropPart => {
  const depth = ((R.halfZ + 0.75) * 2) / 8;
  const at = [0, 0.02, (n - 3.5) * depth];
  const color = n % 2 === 0 ? '#4a4163' : '#423a5a';
  return ['box', [(R.halfX + 0.75) * 2, 0.04, depth], color, at, { finish: 'matt' }];
});
/** Schatten und Stern mit Radius 1 (werden skaliert). */
const SHADOW: readonly PropPart[] = [
  ['disc', [2], '#120a1c', [0, 0.06, 0], { alpha: 0.6, detail: 36 }],
  ['ring', [2, 0.08], '#e0233d', [0, 0.08, 0], { emissive: 0.6, detail: 36 }],
];
const STAR: readonly PropPart[] = [
  ['ball', [1.1], SPARK, [], { emissive: 0.9, detail: 10 }],
  ...[0, 1, 2, 3].map((n): PropPart => {
    const d = 0.9 - n * 0.18;
    return [
      'ball',
      [d, 1.2, d],
      HOT,
      [0.1 * n, 0.7 + n * 0.75, 0.15 * n],
      { emissive: 0.8, alpha: 0.7 - n * 0.13, detail: 8 },
    ];
  }),
];
/** Funke: Kugel mit vier Zacken, dreht sich im Flug. */
const GLINT: readonly PropPart[] = [
  ['ball', [0.5], SPARK, [], { emissive: 1, detail: 10 }],
  ['box', [0.95, 0.16, 0.16], HOT, [], { emissive: 0.9 }],
  ['box', [0.16, 0.16, 0.95], HOT, [], { emissive: 0.9 }],
];
const TARGET: readonly PropPart[] = [
  ['ring', [0.9, 0.09], '#ffffff', [0, 0.05, 0], { emissive: 0.8, detail: 24 }],
];
const GLINT_SCALE = [1.25, 0.95, 0.65] as const;

class Sternschnuppen extends KitMinigame<SternLogic, SternEvent> {
  private pools: Record<'shadow' | 'star' | 'glint' | 'target', NodePool<TransformNode>> | null =
    null;

  constructor() {
    super(INFO, 'stern', SternLogic, SternBot);
  }

  protected async build(stage: MinigameStage, _logic: SternLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ARENA, { zoom: 0.74 });
    await buildArena(stage, ARENA, { ort: 'dachboden', kulisse: true });
    buildParts(stage, stage.node('dielen'), PLANKS, 'dielen', 0);
    const pool = (role: string, parts: readonly PropPart[]) =>
      new NodePool(() => buildProp(stage, role, parts, stage.count));
    this.pools = {
      shadow: pool('sternschatten', SHADOW),
      star: pool('sternschnuppe', STAR),
      glint: pool('funke', GLINT),
      target: pool('landepunkt', TARGET),
    };
    await this.pools.shadow.warm(stage, 3);
    await this.pools.star.warm(stage, 3);
    await this.pools.glint.warm(stage, 8);
    await this.pools.target.warm(stage, 8);
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SternLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: SternLogic) {
    const who = logic.gazer(slot);
    return who && logic.clock.time < who.stunUntil ? 'versengt!' : undefined;
  }

  protected override banner(logic: SternLogic) {
    return logic.clock.finale ? 'Sternenregen!' : undefined;
  }

  protected onEvent(event: SternEvent, fx: Sdk.MinigameFx, logic: SternLogic): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'warn':
      case 'fade':
        return;
      case 'impact': {
        const { x, z } = event.star.shape;
        const big = logic.isBig(event.star);
        fx.sound('hit', { pitch: big ? 0.7 : 1.1 });
        fx.burst('impact', { x, y: 0.3, z }, HOT);
        if (big) fx.shake(0.25);
        return;
      }
      case 'scorch':
        fx.sound('lose', { volume: 0.7 });
        {
          fx.burst('smoke', { x: event.who.x, y: 1.2, z: event.who.z });
          return;
        }
      case 'hop': {
        fx.sound('tick', { volume: 0.3, pitch: 1.6 });
        return;
      }
      case 'catch':
        fx.sound('coin', { pitch: 0.8 + event.points * 0.15 });
        if (event.points > 2) fx.burst('sparkle', { x: event.who.x, y: 1, z: event.who.z }, SPARK);
    }
  }

  protected sync(dt: number, logic: SternLogic): void {
    const now = logic.clock.time;
    const { pools } = this;
    if (pools) for (const pool of Object.values(pools)) pool.releaseAll();
    for (const star of this.over ? [] : logic.stars.hazards) {
      if (!pools || star.phase !== 'warn') continue;
      const p = (now - star.warnAt) / (star.activeAt - star.warnAt);
      const radius = logic.isBig(star) ? R.bigRadius : R.smallRadius;
      const { x, z } = star.shape;
      const shadow = pools.shadow.acquire(star.id);
      shadow.position.set(x, 0.05, z);
      shadow.scaling.setAll(radius * (0.35 + 0.65 * p));
      // Der Stern selbst kommt erst in der letzten Drittelsekunde ins Bild.
      const height = (1 - p) * 26;
      const node = pools.star.acquire(star.id);
      node.position.set(x + height * 0.12, height + 0.4, z + height * 0.18);
      node.scaling.setAll(radius);
    }
    for (const spark of this.over ? [] : logic.sparks) {
      const at = logic.sparkAt(spark);
      const glint = pools?.glint.acquire(spark.id);
      glint?.position.set(at.x, at.y + 0.35, at.z);
      if (glint) glint.rotation.y = now * 7;
      glint?.scaling.setAll(GLINT_SCALE[spark.hop] ?? 0.65);
      pools?.target.acquire(spark.id).position.set(spark.to.x, 0, spark.to.z);
    }
    for (const who of logic.gazers) {
      const figure = this.figures.get(who.slot);
      figure?.place(who.x, who.z, who.heading);
      figure?.show(walkerFigureState(who, now), dt, this.over);
    }
  }
}

export const sternschnuppen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Sternschnuppen(),
};
