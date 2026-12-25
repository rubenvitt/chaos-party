/**
 * Spinnennetz (MG-126) – Ansicht: Astgewirr in der Dämmerung von der Seite, die Ebene steht
 * senkrecht. Fäden tragen Farbe und Symbol des Slots (Tropfen in Symbolform in der Mitte). Eine
 * gestrichelte Bahn kündigt jede Fliege an, bei Hummeln ist sie golden. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, distance, type Point } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  SlotPools,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  mergedPool,
  propPool,
  symbolPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { NetzBot } from './bot.ts';
import { SPINNENNETZ_INFO as INFO } from './info.ts';
import { KNOTS, NETZ_RULES as R, NetzLogic, type NetzEvent, type Spider } from './logic.ts';

/** Waldboden unter dem Netz, nur Kulisse. */
const CLEARING = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: 2.2 });
/** Höhe der Mitte des Netzes über dem Waldboden. */
const MID = R.halfZ + 0.9;
const FIGURE = 0.62;
const DASHES = 9;
const MATT = { finish: 'matt', detail: 10 } as const;
const BARK = '#7a5230';

/** Dämmerung hinter den Ästen: So heben sich helle Fäden ab. */
const DUSK: readonly PropPart[] = [
  ['box', [34, 20, 0.1], '#22305c', [0, 5, 3.4], { finish: 'matt' }],
  ['ball', [2.2, 2.2, 0.2], '#ffd9a0', [-4.6, 7.4, 3.2], { emissive: 0.8, detail: 20 }],
];
/** Ast von Knoten zu Knoten (stehend in der x/y-Ebene). */
const branch = (a: Point, b: Point, thick: number): PropPart => {
  const at = [(a.x + b.x) / 2, MID + (a.z + b.z) / 2, 0.75];
  const rot = [0, 0, -Math.atan2(b.x - a.x, b.z - a.z)];
  return ['cyl', [thick * 0.7, thick, distance(a, b) + 0.4], BARK, at, { ...MATT, rot }];
};
/** Äste: der Rand reihum, dazu Zweige in die Mitte. */
const TREE: readonly PropPart[] = [
  ...Array.from({ length: 12 }, (_, n) => [n, (n + 1) % 12, 0.34] as const),
  ...([
    [11, 12, 0.24],
    [1, 13, 0.2],
    [5, 14, 0.24],
    [8, 13, 0.2],
  ] as const),
].flatMap(([a, b, thick]) => {
  const [from, to] = [KNOTS[a], KNOTS[b]];
  return from && to ? [branch(from, to, thick)] : [];
});
const KNOT: readonly PropPart[] = [
  ['ball', [0.5, 0.5, 0.4], '#d9a566', [0, 0, 0.35], { finish: 'lack', detail: 12 }],
];
/** Faden der Länge 1 entlang +Y. */
const STRAND: readonly PropPart[] = [
  ['cyl', [0.13, 0.13, 1], SLOT_COLOR, [0, 0.5, 0], { emissive: 0.6, detail: 8 }],
];
const LEGS: readonly PropPart[] = [-1, 1].flatMap((side) =>
  [0.95, 0.35, -0.3, -0.9].flatMap((lean): PropPart[] => [
    [
      'box',
      [0.7, 0.09, 0.09],
      '#2b2430',
      [side * 0.55, 0.62 + lean * 0.3, 0.1],
      { ...MATT, rot: [0, 0, side * lean] },
    ],
  ]),
);
const wings: readonly PropPart[] = [-1, 1].map((side): PropPart => {
  const rot = [0, 0, side * 0.5];
  return [
    'ball',
    [0.5, 0.12, 0.3],
    '#e8f6ff',
    [side * 0.2, 0.22, 0],
    { alpha: 0.75, rot, detail: 8 },
  ];
});
const FLY: readonly PropPart[] = [
  ['ball', [0.42, 0.34, 0.34], '#8fe07a', [], { emissive: 0.35, detail: 10 }],
  ...wings,
];
const BUMBLE: readonly PropPart[] = [
  ['ball', [0.78, 0.62, 0.62], '#ffc21f', [], { emissive: 0.4, detail: 12 }],
  ['cyl', [0.64, 0.64, 0.14], '#2b2118', [], { detail: 14, rot: [0, 0, Math.PI / 2] }],
  ...wings,
];
const dash = (color: string): readonly PropPart[] => [
  ['ball', [0.16], color, [], { emissive: 0.7, detail: 6 }],
];

class Spinnennetz extends KitMinigame<NetzLogic, NetzEvent> {
  private threads: SlotPools | null = null;
  private drops: SlotPools | null = null;
  private flies: NodePool<TransformNode> | null = null;
  private bumbles: NodePool<TransformNode> | null = null;
  private dashes: NodePool<TransformNode> | null = null;
  private goldDashes: NodePool<TransformNode> | null = null;
  private readonly legs = new Map<Slot, TransformNode>();
  private readonly lines = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'netz', NetzLogic, NetzBot);
  }

  protected async build(stage: MinigameStage, _logic: NetzLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', CLEARING, { zoom: 0.84, targetY: MID - 0.3 });
    await buildArena(stage, CLEARING, { ort: 'wald' });
    buildParts(stage, stage.node('daemmerung'), DUSK, 'daemmerung', 0);
    buildParts(stage, stage.node('geaest'), TREE, 'geaest', 0);
    const knots = await mergedPool(stage, 'knoten', KNOT, KNOTS.length);
    for (const [index, { x, z }] of KNOTS.entries())
      knots.acquire(index).position.set(x, MID + z, 0);
    const { players } = ctx;
    this.threads = await SlotPools.create(players, ({ color: slotColor }) =>
      mergedPool(stage, 'faden', STRAND, R.maxThreads, { slotColor }),
    );
    const drop = { radius: 0.3, depth: 0.14, emissive: 0.5 };
    this.drops = await SlotPools.create(players, (player) =>
      symbolPool(stage, 'fadenzeichen', player, drop, R.maxThreads),
    );
    this.flies = await propPool(stage, 'fliege', FLY, 4);
    this.bumbles = await propPool(stage, 'hummel', BUMBLE, 2);
    this.dashes = await mergedPool(stage, 'flugbahn', dash('#c9f7b8'), DASHES * 2);
    this.goldDashes = await mergedPool(stage, 'hummelbahn', dash('#ffd43b'), DASHES);
    for (const player of players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.legs.set(slot, buildProp(stage, 'spinnenbeine', LEGS, slot));
      const line = buildProp(stage, 'spinnfaden', STRAND, slot, { slotColor, hidden: true });
      this.lines.set(slot, line);
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.45 });
      figure.root.scaling.setAll(FIGURE);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: NetzLogic): NetzEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.spin(slot) : null;
  }

  protected override status(slot: Slot, logic: NetzLogic) {
    return logic.spider(slot)?.from == null ? undefined : 'Faden hängt';
  }

  protected onEvent(event: NetzEvent, fx: Sdk.MinigameFx, logic: NetzLogic): void {
    const color = 'slot' in event ? this.figures.get(event.slot)?.player.color : undefined;
    if (event.type === 'anchor') fx.sound('tick', { pitch: 1.3 });
    else if (event.type === 'miss') fx.sound('buzz', { volume: 0.25 });
    else if (event.type === 'span') {
      fx.sound('whoosh', { volume: 0.5, pitch: 1.4 });
      if (event.cut.length > 0) fx.sound('hit', { volume: 0.6 });
      for (const cut of event.cut) {
        const [a, b] = logic.ends(cut);
        fx.burst('impact', { x: (a.x + b.x) / 2, y: MID + (a.z + b.z) / 2, z: 0 });
      }
    } else if (event.type === 'caught') {
      const at = { x: event.at.x, y: MID + event.at.z, z: -0.2 };
      fx.sound(event.fly.bumble ? 'coin' : 'pop');
      fx.burst(event.fly.bumble ? 'stars' : 'sparkle', at, color);
    } else if (event.fly.bumble) fx.sound('buzz', { volume: 0.35, pitch: 0.6 });
  }

  protected sync(dt: number, logic: NetzLogic): void {
    this.threads?.recycle();
    this.drops?.recycle();
    for (const thread of logic.threads) {
      const [a, b] = logic.ends(thread);
      this.stretch(this.threads?.acquire(thread.slot, thread.id), a, b);
      const y = MID + (a.z + b.z) / 2 - 0.28;
      this.drops?.acquire(thread.slot, thread.id)?.position.set((a.x + b.x) / 2, y, -0.18);
    }
    this.threads?.sweep();
    this.drops?.sweep();
    this.syncFlies(logic);
    for (const spider of logic.spiders) this.syncSpider(spider, dt);
  }

  private syncFlies(logic: NetzLogic): void {
    const now = logic.clock.time;
    const pools = [this.flies, this.bumbles, this.dashes, this.goldDashes];
    for (const pool of pools) pool?.recycle();
    for (const fly of logic.flies) {
      const { from, to, id, bumble, startAt } = fly;
      if (now < startAt) {
        // Die Bahn läuft in Flugrichtung an: Punkt für Punkt, bis die Fliege kommt.
        const shown = Math.ceil(DASHES * (1 - (startAt - now) / R.flyWarnS));
        for (let n = 0; n < shown; n++) {
          const t = (n + 1) / (DASHES + 1);
          const at = { x: from.x + (to.x - from.x) * t, y: MID + from.z + (to.z - from.z) * t };
          const pool = bumble ? this.goldDashes : this.dashes;
          pool?.acquire(id * DASHES + n).position.set(at.x, at.y, 0.1);
        }
        continue;
      }
      const { x, z } = logic.flyAt(fly, now);
      const node = (bumble ? this.bumbles : this.flies)?.acquire(id);
      node?.position.set(x, MID + z + Math.sin(now * 14 + id) * 0.06, -0.1);
      if (node) node.rotation.z = Math.sin(now * 40) * 0.2;
    }
    for (const pool of pools) pool?.sweep();
  }

  private syncSpider(spider: Spider, dt: number): void {
    const { slot, x, z, stickX, stickY, from } = spider;
    const moving = Math.hypot(stickX, stickY) > 0.15;
    const y = MID + z - 0.45;
    const figure = this.figures.get(slot);
    figure?.place(x, -0.35, Math.PI + stickX * -0.7, y);
    figure?.show({ stunned: false, moving }, dt, this.over);
    const legs = this.legs.get(slot);
    legs?.position.set(x, y, -0.2);
    legs?.scaling.set(1, moving ? 1 + Math.sin(legBeat(x, z)) * 0.18 : 1, 1);
    const line = this.lines.get(slot);
    const anchor = from === null ? undefined : KNOTS[from];
    line?.setEnabled(anchor !== undefined && !this.over);
    if (anchor) this.stretch(line, anchor, spider);
  }

  private stretch(node: TransformNode | undefined, from: Point, to: Point): void {
    if (!node) return;
    node.position.set(from.x, MID + from.z, 0);
    node.rotation.z = -Math.atan2(to.x - from.x, to.z - from.z);
    node.scaling.y = distance(from, to);
  }
}

/** Beinschlag nach zurückgelegtem Weg: krabbeln statt gleiten. */
function legBeat(x: number, z: number): number {
  return (x + z) * 9;
}

export const spinnennetz: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Spinnennetz(),
};
