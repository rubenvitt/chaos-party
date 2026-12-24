/**
 * Farbraupe (MG-099) – Ansicht: Gemüsebeet von oben, am oberen Rand die Riesenraupe. Jede Farbe hat
 * ihr eigenes Zeichen, auf Blättern und auf den Gliedern der Riesenraupe gleich.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RaupenBot } from './bot.ts';
import { FARBRAUPE_INFO as INFO } from './info.ts';
import { RAUPEN_RULES as R, RaupenLogic, type Crawler, type RaupenEvent } from './logic.ts';

const BED = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.5, halfZ: R.halfZ + 0.5 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 14 } as const;
const COLORS = ['#e0233d', '#1f6fd6', '#ffd43b', '#8a3ffc', '#ff7a00'] as const;
const GIANT = { x: 2.2, z: R.halfZ + 1.7, gap: 1.75 } as const;
const FIGURE = 0.72;

/** Zeichen je Farbe, von oben gesehen, auf Höhe `y`. */
const mark = (kind: number, y: number, size = 1): PropPart[] => {
  const dark = kind === 2 ? '#1d1410' : '#ffffff';
  const look = { emissive: 0.4 } as const;
  switch (kind) {
    case 0:
      return [['cyl', [0.6 * size, 0.6 * size, 0.06], dark, [0, y, 0], { ...look, detail: 3 }]];
    case 1:
      return [['box', [0.44 * size, 0.06, 0.44 * size], dark, [0, y, 0], look]];
    case 2:
      return [['cyl', [0.44 * size, 0.44 * size, 0.06], dark, [0, y, 0], { ...look, detail: 18 }]];
    case 3:
      return [['ring', [0.42 * size, 0.12 * size], dark, [0, y, 0], { ...look, detail: 18 }]];
    default:
      return [
        ['box', [0.62 * size, 0.06, 0.17 * size], dark, [0, y, 0], look],
        ['box', [0.17 * size, 0.06, 0.62 * size], dark, [0, y, 0], look],
      ];
  }
};
const leafOf = (color: string, kind: number): readonly PropPart[] => [
  ['ball', [1.05, 0.16, 1.5], color, [0, 0.14, 0], MATT],
  ['cyl', [0.1, 0.1, 0.5], '#3f7d2c', [0, 0.12, -0.85], { ...MATT, rot: [Math.PI / 2] }],
  ...mark(kind, 0.23, 1.15),
];
const LINK_PARTS: readonly PropPart[] = [
  ['ball', [0.62, 0.5, 0.62], SLOT_COLOR, [0, 0.27, 0], { ...LACK, detail: 10 }],
];
const giantLink = (color: string, kind: number): readonly PropPart[] => [
  ['ball', [1.8, 1.4, 1.8], color, [0, 0.6, 0], LACK],
  ...mark(kind, 1.32, 1.9),
];
/** Zusammengerollt zeigt die Riesenraupe nur Grün. */
const GREEN: readonly PropPart[] = [['ball', [1.7, 1.2, 1.7], '#79b84a', [0, 0.5, 0], MATT]];
const HEAD: readonly PropPart[] = [
  ['ball', [2, 1.7, 2], '#5a9a34', [0, 0.75, 0], LACK],
  ['ball', [0.5], '#ffffff', [-0.36, 1.45, -0.5], LACK],
  ['ball', [0.5], '#ffffff', [0.36, 1.45, -0.5], LACK],
  ['ball', [0.24], '#1d1410', [-0.36, 1.66, -0.62], LACK],
  ['ball', [0.24], '#1d1410', [0.36, 1.66, -0.62], LACK],
];

class Farbraupe extends KitMinigame<RaupenLogic, RaupenEvent> {
  private readonly leaves: NodePool<TransformNode>[] = [];
  private readonly giant: { shown: NodePool<TransformNode>[]; hidden: TransformNode[] } = {
    shown: [],
    hidden: [],
  };
  private head: TransformNode | null = null;
  private readonly tails = new Map<Slot, NodePool<TransformNode>>();

  constructor() {
    super(INFO, 'raupe', RaupenLogic, RaupenBot);
  }

  protected async build(stage: MinigameStage, _logic: RaupenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', BED, { zoom: 0.72 });
    await buildArena(stage, BED, { ort: 'garten' });
    for (const [kind, color] of COLORS.entries()) {
      this.leaves.push(await propPool(stage, 'blatt', leafOf(color, kind), 3));
      this.giant.shown.push(await propPool(stage, 'riesenglied', giantLink(color, kind), 1));
    }
    for (let n = 0; n < R.length; n++) {
      const at = { x: GIANT.x + (n - 2) * GIANT.gap, z: GIANT.z };
      this.giant.hidden.push(buildProp(stage, 'riesenraupe', GREEN, n, at));
    }
    this.head = buildProp(stage, 'raupenkopf', HEAD, 0, {
      x: GIANT.x - 3 * GIANT.gap - 0.1,
      z: GIANT.z,
    });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const pool = new NodePool(() => {
        return buildProp(stage, 'raupenglied', LINK_PARTS, stage.count, { slotColor });
      });
      await pool.warm(stage, R.goal + 2);
      this.tails.set(slot, pool);
      const figure = await SlotFigure.create(stage, player, { ringRadius: 0.5, badgeHeight: 1.7 });
      figure.root.scaling.scaleInPlace(FIGURE);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RaupenLogic): RaupenEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.eat(slot) : null;
  }

  protected override status(slot: Slot, logic: RaupenLogic) {
    const who = logic.crawler(slot);
    if (!who || logic.showing || logic.round < 0) return undefined;
    // Wie weit man ist, hilft beim Zählen, ohne die Farbe zu verraten.
    return `sucht Farbe ${who.step + 1}`;
  }

  protected override banner(logic: RaupenLogic) {
    return logic.showing ? 'Merkt euch die Farben!' : undefined;
  }

  protected onEvent(event: RaupenEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'show') {
      fx.sound('pop');
      return;
    }
    if (event.type === 'hide') {
      fx.sound('go');
      return;
    }
    const { who } = event;
    const color = this.figures.get(who.slot)?.player.color;
    const at = { x: who.x, y: 0.8, z: who.z };
    switch (event.type) {
      case 'miss': {
        fx.sound('tick', { volume: 0.3 });
        return;
      }
      case 'right':
        fx.sound('coin', { volume: 0.5, pitch: 0.9 + who.step * 0.08 });
        {
          fx.burst('sparkle', at, COLORS[event.leaf.kind]);
          return;
        }
      case 'wrong':
        fx.sound('bump', { volume: 0.6 });
        {
          fx.burst('smoke', at);
          return;
        }
      case 'done':
        fx.sound('score');
        {
          fx.burst('confetti', at, color);
          return;
        }
      case 'bite': {
        const end = event.victim.tail.at(-1) ?? event.victim;
        fx.sound('hit', { volume: 0.6, pitch: 1.3 });
        fx.burst('impact', { x: end.x, y: 0.5, z: end.z });
      }
    }
  }

  protected sync(dt: number, logic: RaupenLogic): void {
    const now = logic.clock.time;
    for (const pool of [...this.leaves, ...this.giant.shown]) pool.releaseAll();
    for (const leaf of logic.leaves) {
      if (!logic.grown(leaf)) continue;
      const turning = logic.turning(leaf);
      // Kurz vor dem Wechsel blitzt immer öfter die nächste Farbe auf.
      const blink = turning > 0 && (turning * 5) % 1 < turning * 0.7;
      const node = this.leaves[blink ? leaf.next : leaf.kind]?.acquire(leaf.id);
      node?.position.set(leaf.x, 0, leaf.z);
      if (!node) continue;
      node.rotation.y = leaf.id * 1.3 + Math.sin(now * (turning > 0 ? 22 : 1.5)) * 0.1;
      node.scaling.setAll(Math.min(1, 0.2 + (now - leaf.grownAt) * 3));
    }
    for (const [n, hidden] of this.giant.hidden.entries()) {
      const kind = logic.showing ? logic.sequence[n] : undefined;
      const wave = Math.sin(now * 4 - n * 0.9) * 0.12;
      hidden.setEnabled(kind === undefined);
      hidden.position.y = wave;
      if (kind === undefined) continue;
      this.giant.shown[kind]?.acquire(n).position.set(hidden.position.x, wave + 0.1, GIANT.z);
    }
    if (this.head) this.head.rotation.y = Math.sin(now * 2) * 0.15;
    for (const who of logic.crawlers) this.syncCrawler(who, logic, dt);
  }

  private syncCrawler(who: Crawler, logic: RaupenLogic, dt: number): void {
    const now = logic.clock.time;
    const pool = this.tails.get(who.slot);
    pool?.releaseAll();
    for (const [n, { x, z }] of who.tail.entries()) {
      const node = pool?.acquire(n);
      node?.position.set(x, Math.abs(Math.sin(now * 7 - n * 0.8)) * 0.08, z);
      node?.scaling.setAll(n === who.tail.length - 1 ? 0.78 : 1);
    }
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, who.z, who.heading);
    if (now < who.busyUntil && !this.over) figure?.anim.play('hit');
    else figure?.show({ stunned: false, moving: isMoving(who) }, dt, this.over);
  }
}

export const farbraupe: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Farbraupe(),
};
