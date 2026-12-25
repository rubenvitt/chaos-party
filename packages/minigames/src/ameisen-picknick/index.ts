/**
 * Ameisen beim Picknick (MG-183) – Ansicht von oben: karierte Decke voller Essen, die Ameisen kommen
 * von allen Seiten und tragen es auf dem Rücken weg.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  CoopMinigame,
  createCamera,
  GoodsPools,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PicnicBot } from './bot.ts';
import { AMEISEN_PICKNICK_INFO as INFO } from './info.ts';
import { PICNIC_RULES as R, PicnicLogic, type PicnicEvent } from './logic.ts';

const MEADOW = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const PUFF_S = 0.28;

/** Decke mit roten Karos. */
const RUG: readonly PropPart[] = [
  ['box', [R.rugX * 2 + 0.3, 0.05, R.rugZ * 2 + 0.3], '#fffaf0', [0, 0.04, 0], MATT],
  ...Array.from({ length: 4 }, (_, n): PropPart => {
    const x = (n - 1.5) * 1.7;
    return ['box', [0.7, 0.03, R.rugZ * 2 + 0.3], '#f08a80', [x, 0.07, 0], MATT];
  }),
  ...Array.from({ length: 3 }, (_, n): PropPart => {
    const z = (n - 1) * 1.6;
    return ['box', [R.rugX * 2 + 0.3, 0.03, 0.7], '#f08a80', [0, 0.075, z], MATT];
  }),
];
const FOODS: readonly (readonly PropPart[])[] = [
  [
    ['cyl', [0.78, 0.78, 0.3], '#8a4b2a', [0, 0.15, 0], LACK],
    ['cyl', [0.8, 0.8, 0.1], '#ffd6e6', [0, 0.34, 0], LACK],
    ['ball', [0.24], '#e8392e', [0, 0.48, 0], LACK],
  ],
  [
    ['ball', [0.62, 0.5, 0.72], '#e8392e', [0, 0.26, 0], { ...LACK, emissive: 0.15 }],
    ['cyl', [0, 0.5, 0.16], '#3fa34d', [0, 0.46, 0.22], { ...MATT, detail: 6 }],
  ],
  [
    ['box', [0.78, 0.34, 0.6], '#ffc93c', [0, 0.18, 0], LACK],
    ['ball', [0.2, 0.1, 0.2], '#e09a1f', [-0.18, 0.35, 0.1], MATT],
    ['ball', [0.16, 0.1, 0.16], '#e09a1f', [0.18, 0.35, -0.12], MATT],
  ],
  [
    ['ring', [0.42, 0.17], '#b5692c', [-0.2, 0.14, 0.06], LACK],
    ['ring', [0.42, 0.17], '#b5692c', [0.2, 0.14, 0.06], LACK],
    ['ring', [0.42, 0.17], '#b5692c', [0, 0.14, -0.22], LACK],
  ],
];
const ANT: readonly PropPart[] = [
  ['ball', [0.36, 0.32, 0.48], '#3a2a3f', [0, 0.24, -0.36], LACK],
  ['ball', [0.26, 0.24, 0.3], '#3a2a3f', [0, 0.24, 0], LACK],
  ['ball', [0.34, 0.32, 0.34], '#3a2a3f', [0, 0.28, 0.32], LACK],
  ...[-0.18, 0, 0.18].map((z): PropPart => {
    return ['box', [0.86, 0.05, 0.07], '#3a2a3f', [0, 0.14, z], LACK];
  }),
  ['ball', [0.13], '#ffffff', [-0.1, 0.42, 0.42], MATT],
  ['ball', [0.13], '#ffffff', [0.1, 0.42, 0.42], MATT],
];
/** Luftstoß: drei Bögen, die nach vorn breiter werden. */
const GUST: readonly PropPart[] = [0.9, 1.5, 2.1].flatMap((far, n): PropPart[] =>
  [-0.5, 0, 0.5].map((turn): PropPart => [
    'box',
    [0.38 + n * 0.22, 0.06, 0.12],
    '#ffffff',
    [Math.sin(turn) * far, 0.7, Math.cos(turn) * far],
    { emissive: 0.6, alpha: 0.75, rot: [0, turn] },
  ]),
);

class AmeisenPicknick extends CoopMinigame<PicnicLogic, PicnicEvent> {
  private foods: GoodsPools | null = null;
  private ants: NodePool<TransformNode> | null = null;
  private gusts: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'picknick', PicnicLogic, PicnicBot);
  }

  protected async build(stage: MinigameStage) {
    createCamera(stage, 'draufsicht', MEADOW, { zoom: 0.68 });
    await buildArena(stage, MEADOW, { ort: 'garten', kulisse: false });
    buildProp(stage, 'picknickdecke', RUG, 0, { compact: true });
    this.foods = await GoodsPools.create(stage, 'leckerei', FOODS, 6);
    this.ants = await compactPool(stage, 'ameise', ANT, R.maxAnts);
    this.gusts = await compactPool(stage, 'pusten', GUST, 4);
    await this.addFigures(stage, { ringRadius: 0.55 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: PicnicLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    if (input.type !== 'press') return null;
    if (input.button === 'b') return logic.snack(slot);
    const [first, ...hits] = logic.puff(slot);
    // Was der Luftstoß trifft, meldet die Logik sofort, `input` gibt nur ein Ereignis weiter.
    if (this.ctx) for (const hit of hits) this.onEvent(hit, this.ctx.fx);
    return first;
  }

  protected override status(slot: Slot, logic: PicnicLogic) {
    const who = logic.guest(slot);
    if (!who) return undefined;
    if (who.food) return 'trägt Essen';
    return logic.clock.time < who.fullUntil ? 'pappsatt' : undefined;
  }

  protected onEvent(event: PicnicEvent, fx: Sdk.MinigameFx): void {
    const { x, z } = 'who' in event ? event.who : event.ant;
    switch (event.type) {
      case 'puff': {
        fx.sound('whoosh', { volume: 0.4, pitch: 1.4 });
        return;
      }
      case 'shoo': {
        fx.sound('tick', { pitch: 1.6 });
        fx.burst('dust', { x, y: 0.4, z });
        return;
      }
      case 'saved': {
        fx.sound('score');
        fx.burst('sparkle', { x, y: 0.9, z }, '#ffe14d');
        return;
      }
      case 'snack': {
        fx.sound('pop', { pitch: 0.7 });
        fx.burst('confetti', { x, y: 1.2, z }, '#ffb52e');
        return;
      }
      case 'pick': {
        fx.sound('pop', { volume: 0.5, pitch: 1.3 });
        return;
      }
      case 'grab': {
        fx.sound('bump', { volume: 0.25, pitch: 1.8 });
        return;
      }
      case 'stolen': {
        fx.sound('buzz', { volume: 0.4 });
        fx.burst('smoke', { x, y: 0.4, z });
      }
    }
  }

  protected sync(dt: number, logic: PicnicLogic): void {
    const now = logic.clock.time;
    this.foods?.begin();
    for (const { at, id, kind, x, z } of logic.foods) {
      const y = at === 'ameise' ? 0.45 : at === 'hand' ? 1.1 : 0.08;
      this.foods?.put(kind, id, { x, y, z }, at === 'ameise' ? 0.85 : 1);
    }
    this.foods?.end();
    this.ants?.recycle();
    for (const { heading, id, x, z } of logic.ants) {
      const node = this.ants?.acquire(id);
      node?.position.set(x, 0.02, z);
      node?.rotation.set(0, heading + Math.sin(now * 18 + id) * 0.12, 0);
    }
    this.ants?.sweep();
    this.gusts?.recycle();
    for (const who of logic.guests) {
      this.pose(who.slot, who, { stunned: false, moving: isMoving(who) }, dt);
      const age = (now - who.puffAt) / PUFF_S;
      if (age >= 1 || this.over) continue;
      const gust = this.gusts?.acquire(who.slot);
      gust?.position.set(who.x, 0, who.z);
      gust?.rotation.set(0, who.heading, 0);
      gust?.scaling.setAll(0.6 + age * 0.45);
    }
    this.gusts?.sweep();
  }
}

export const ameisenPicknick: Sdk.MinigameModule = {
  info: INFO,
  create: () => new AmeisenPicknick(),
};
