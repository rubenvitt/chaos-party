/**
 * Hütchen-Huhn (MG-091) – Ansicht: Hühnerhof mit einer Reihe umgedrehter Töpfe, dahinter das Huhn.
 * Zum Merken und Auflösen fliegen die Töpfe hoch, beim Mischen fahren zwei umeinander herum. Eine
 * Leine hält alle zurück, bis gelaufen werden darf.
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
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { HuhnBot } from './bot.ts';
import { HUETCHEN_HUHN_INFO as INFO } from './info.ts';
import { HuhnLogic, type Content, type HuhnEvent } from './logic.ts';

const YARD = arenaLayout({ form: 'eckig', halfX: 6.6, halfZ: 3.4 });
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
const LIFT_S = 0.35;
const ROPE_Z = -1.1;

/** Umgedrehter Blumentopf: Rand unten, Loch oben. */
const POT: readonly PropPart[] = [
  ['cyl', [0.95, 1.35, 1.15], '#d06a35', [0, 0.72, 0], MATT],
  ['cyl', [1.55, 1.55, 0.3], '#e58a4e', [0, 0.17, 0], MATT],
  ['cyl', [0.26, 0.26, 0.04], '#5b2c14', [0, 1.31, 0], MATT],
];
const egg = (color: string, emissive = 0): readonly PropPart[] => [
  ['ball', [0.72, 0.95, 0.72], color, [0, 0.5, 0], { ...LACK, emissive }],
];
const EGGS: Readonly<Record<Exclude<Content, 'leer'>, readonly PropPart[]>> = {
  gold: egg('#ffc928', 0.35),
  ei: egg('#fff6e6'),
  // Faul: grün mit Flecken und Gestank, damit man es nicht nur an der Farbe erkennt.
  faul: [
    ...egg('#8bb04a'),
    ['ball', [0.24], '#46602a', [-0.22, 0.62, -0.26], MATT],
    ['ball', [0.2], '#46602a', [0.2, 0.36, -0.3], MATT],
    ['ball', [0.36, 0.26, 0.36], '#b6d96a', [0.32, 1.15, 0], { alpha: 0.6 }],
    ['ball', [0.28, 0.2, 0.28], '#b6d96a', [-0.24, 1.35, 0], { alpha: 0.6 }],
  ],
};
/** Schaut zur Kamera (−z). */
const HEN: readonly PropPart[] = [
  ['ball', [1.7, 1.5, 1.9], '#fff8ec', [0, 1.05, 0.1], MATT],
  ['ball', [0.95, 1.05, 0.95], '#fff8ec', [0, 2.1, -0.45], MATT],
  ['ball', [0.2, 0.42, 0.6], '#e0233d', [0, 2.72, -0.45], LACK],
  ['cyl', [0, 0.3, 0.42], '#ff9f1c', [0, 2.06, -1.05], { ...LACK, rot: [-Math.PI / 2] }],
  ['ball', [0.16], '#1d1410', [-0.26, 2.28, -0.84], LACK],
  ['ball', [0.16], '#1d1410', [0.26, 2.28, -0.84], LACK],
  ['ball', [0.5, 0.9, 1.2], '#f1dcb8', [-0.82, 1.1, 0.15], MATT],
  ['ball', [0.5, 0.9, 1.2], '#f1dcb8', [0.82, 1.1, 0.15], MATT],
];
const ROPE: readonly PropPart[] = [
  ['cyl', [0.1, 0.1, 12.6], '#e0233d', [0, 0.62, 0], { detail: 8, rot: [0, 0, Math.PI / 2] }],
  ...[-6.3, 6.3].map((x): PropPart => ['cyl', [0.2, 0.26, 0.9], '#ffffff', [x, 0.45, 0], LACK]),
];

class HuetchenHuhn extends KitMinigame<HuhnLogic, HuhnEvent> {
  private hen: TransformNode | null = null;
  private rope: TransformNode | null = null;
  private pots: NodePool<TransformNode> | null = null;
  private readonly eggs = new Map<Content, NodePool<TransformNode>>();
  private lift = 0;

  constructor() {
    super(INFO, 'huhn', HuhnLogic, HuhnBot);
  }

  protected async build(stage: MinigameStage, _logic: HuhnLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', YARD, { zoom: 0.7 });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    this.hen = buildProp(stage, 'huhn', HEN, 0, { z: 3.6, y: 0.1 });
    this.rope = buildProp(stage, 'leine', ROPE, 0, { z: ROPE_Z });
    this.pots = await propPool(stage, 'topf', POT, 5);
    this.eggs.set('gold', await propPool(stage, 'goldei', EGGS.gold, 1));
    this.eggs.set('ei', await propPool(stage, 'ei', EGGS.ei, 2));
    this.eggs.set('faul', await propPool(stage, 'faules-ei', EGGS.faul, 1));
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.55 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: HuhnLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: HuhnLogic) {
    if (logic.rounds.phase !== 'loesen') return undefined;
    const gain = logic.runner(slot)?.gain ?? null;
    if (gain === null) return 'kein Topf';
    return gain < 0 ? 'Igitt!' : gain > 0 ? `+${gain}` : 'leer';
  }

  protected override banner({ rounds, shuffling, worth }: HuhnLogic) {
    if (rounds.phase === 'zeigen') {
      if (shuffling) return 'Augen auf!';
      return worth > 1 ? 'Doppelt! Wo ist das Goldei?' : 'Wo ist das Goldei?';
    }
    if (rounds.phase === 'fragen') return 'Lauft zum Topf!';
    return undefined;
  }

  protected onEvent(event: HuhnEvent, fx: Sdk.MinigameFx, logic: HuhnLogic): void {
    if (event.type === 'swap') {
      fx.sound('whoosh', { volume: 0.4, pitch: 0.8 + logic.rounds.round * 0.12 });
      return;
    }
    if (event.type === 'phase') {
      if (event.phase === 'fragen') fx.sound('go');
      else if (event.phase !== 'ende') fx.sound('pop', { pitch: 0.8 });
      return;
    }
    const { content, who } = event;
    const at = { x: who.x, y: 1.4, z: who.z };
    if (content === 'leer') return;
    fx.sound(content === 'gold' ? 'cheer' : content === 'ei' ? 'coin' : 'lose', { volume: 0.6 });
    if (content === 'faul') fx.burst('smoke', at, '#8bb04a');
    else fx.burst(content === 'gold' ? 'confetti' : 'sparkle', at);
  }

  protected sync(dt: number, logic: HuhnLogic, stage: MinigameStage): void {
    const now = logic.clock.time;
    const { phase } = logic.rounds;
    const up = logic.open ? 1 : 0;
    const jump = stage.ctx.testMode || dt === 0;
    this.lift += Math.max(-1, Math.min(1, up - this.lift)) * (jump ? 1 : Math.min(1, dt / LIFT_S));
    this.pots?.retain(new Set(logic.pots.map(({ id }) => id)));
    for (const pool of this.eggs.values()) pool.releaseAll();
    for (const pot of logic.pots) {
      const { x, z } = logic.spot(pot);
      const node = this.pots?.acquire(pot.id);
      node?.position.set(x, this.lift * 2, z);
      if (node) node.rotation.x = this.lift * 0.5;
      // Unter geschlossenen Töpfen steht nichts in der Szene, auch nicht versteckt.
      if (this.lift > 0.05) this.eggs.get(pot.content)?.acquire(pot.id).position.set(x, 0, z);
    }
    if (this.hen) {
      const busy = logic.shuffling;
      const mid = logic.swap ? (logic.spot(logic.swap.a).x + logic.spot(logic.swap.b).x) / 2 : 0;
      this.hen.position.x += (mid - this.hen.position.x) * (jump ? 1 : Math.min(1, dt * 6));
      this.hen.position.y = 0.1 + (busy ? Math.abs(Math.sin(now * 14)) * 0.25 : 0);
      this.hen.rotation.y = Math.sin(now * (busy ? 9 : 2)) * 0.18;
    }
    this.rope?.setEnabled(phase !== 'fragen' && phase !== 'loesen');
    for (const runner of logic.runners) {
      const figure = this.figures.get(runner.slot);
      const stinks = phase === 'loesen' && (runner.gain ?? 0) < 0;
      figure?.place(runner.x, runner.z, runner.heading);
      figure?.show({ stunned: stinks, moving: logic.moving(runner) }, dt, this.over);
    }
  }
}

export const huetchenHuhn: Sdk.MinigameModule = {
  info: INFO,
  create: () => new HuetchenHuhn(),
};
