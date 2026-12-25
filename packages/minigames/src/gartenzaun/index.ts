/**
 * Gartenzaun (MG-124) – Ansicht: Garten von oben. Offene Zäune sind Pfosten mit Slot-Symbol als
 * Kappe und Latten dazwischen, eingezäunter Garten trägt die Platten des Slots. Eine blasse Latte
 * zeigt, ob der nächste Pfosten noch reicht. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { distance, walkerFigureState, type Point } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  SlotPools,
  TerritoryView,
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  symbolPool,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { ZaunBot } from './bot.ts';
import { GARTENZAUN_INFO as INFO } from './info.ts';
import {
  BEET,
  ZAUN_ARENA as ARENA,
  ZAUN_RULES as R,
  ZaunLogic,
  cornerAt,
  type Fencer,
  type ZaunEvent,
} from './logic.ts';

const TOP = ARENA.surfaceY + 0.04;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const POST: readonly PropPart[] = [['cyl', [0.2, 0.24, 0.8], SLOT_COLOR, [0, 0.4, 0], LACK]];
/** Latten der Länge 1 entlang +Z, das Spiel streckt sie. */
const RAIL: readonly PropPart[] = [
  ['box', [0.1, 0.14, 1], SLOT_COLOR, [0, 0.28, 0.5], LACK],
  ['box', [0.1, 0.14, 1], SLOT_COLOR, [0, 0.58, 0.5], LACK],
];
const GHOST: readonly PropPart[] = [
  ['box', [0.12, 0.05, 1], SLOT_COLOR, [0, 0.12, 0.5], { alpha: 0.55 }],
];
const CORNER: readonly PropPart[] = [
  ['ring', [0.6, 0.09], SLOT_COLOR, [0, 0.06, 0], { ...LACK, emissive: 0.4, detail: 20 }],
];
const GOAT: readonly PropPart[] = [
  ['ball', [0.62, 0.6, 1], '#fbf6ec', [0, 0.72, 0], MATT],
  ['ball', [0.38, 0.42, 0.5], '#fbf6ec', [0, 1.06, 0.55], MATT],
  ['ball', [0.24, 0.2, 0.24], '#c9b8a0', [0, 0.98, 0.8], MATT],
  ['cyl', [0.02, 0.1, 0.24], '#fbf6ec', [0, 0.8, 0.74], MATT],
  ...[-1, 1].flatMap((side): PropPart[] => [
    [
      'cyl',
      [0.03, 0.12, 0.42],
      '#7a6a55',
      [side * 0.13, 1.38, 0.42],
      { ...MATT, rot: [-0.6, 0, side * -0.25] },
    ],
    ['ball', [0.08], '#22222a', [side * 0.16, 1.12, 0.72], MATT],
    ['cyl', [0.12, 0.1, 0.5], '#d9cdb8', [side * 0.2, 0.25, 0.3], MATT],
    ['cyl', [0.12, 0.1, 0.5], '#d9cdb8', [side * 0.2, 0.25, -0.3], MATT],
  ]),
];

class Gartenzaun extends KitMinigame<ZaunLogic, ZaunEvent> {
  private garden: TerritoryView | null = null;
  private posts: SlotPools | null = null;
  private caps: SlotPools | null = null;
  private rails: SlotPools | null = null;
  private goat: TransformNode | null = null;
  private readonly ghosts = new Map<Slot, TransformNode>();
  private readonly corners = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'zaun', ZaunLogic, ZaunBot);
  }

  protected async build(stage: MinigameStage, _logic: ZaunLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ARENA, { zoom: 0.8 });
    await buildArena(stage, ARENA, { ort: 'garten', kulisse: true });
    const { players } = ctx;
    const cells = BEET.where(() => true).map((cell) => BEET.center(cell));
    this.garden = await TerritoryView.create(stage, {
      role: 'garten',
      cells,
      players,
      y: TOP + 0.03,
    });
    this.posts = await SlotPools.create(players, ({ color: slotColor }) =>
      mergedPool(stage, 'pfosten', POST, R.maxPosts, { slotColor }),
    );
    const cap = { radius: 0.24, depth: 0.14, lying: true, emissive: 0.25 };
    this.caps = await SlotPools.create(players, (player) =>
      symbolPool(stage, 'pfostenkappe', player, cap, R.maxPosts),
    );
    this.rails = await SlotPools.create(players, ({ color: slotColor }) =>
      mergedPool(stage, 'latte', RAIL, R.maxPosts, { slotColor }),
    );
    this.goat = buildProp(stage, 'ziege', GOAT, 0);
    for (const player of players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.ghosts.set(
        slot,
        buildProp(stage, 'lattenprobe', GHOST, slot, { slotColor, hidden: true }),
      );
      this.corners.set(slot, buildProp(stage, 'eckmarke', CORNER, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: ZaunLogic): ZaunEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.plant(slot) : null;
  }

  protected override status(slot: Slot, logic: ZaunLogic) {
    const fencer = logic.fencer(slot);
    if (!fencer || fencer.posts.length === 0) return undefined;
    if (logic.goat.prey === slot) return 'Ziege knabbert!';
    return 'Zaun offen';
  }

  protected onEvent(event: ZaunEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'post') {
      const { x, z } = event.at;
      fx.sound('hit', { volume: 0.45, pitch: event.fresh ? 0.9 : 1.15 });
      fx.burst('dust', { x, y: TOP + 0.2, z }, '#8a5a3c');
    } else if (event.type === 'closed') {
      const x = event.posts.reduce((sum, post) => sum + post.x, 0) / event.posts.length;
      const z = event.posts.reduce((sum, post) => sum + post.z, 0) / event.posts.length;
      fx.sound(event.cells >= 9 ? 'cheer' : 'coin');
      fx.burst('confetti', { x, y: TOP + 0.8, z }, this.figures.get(event.slot)?.player.color);
      if (event.stolen > 0) fx.sound('whoosh', { volume: 0.5 });
    } else if (event.type === 'eaten') {
      const { x, z } = event.at;
      fx.sound('lose', { volume: 0.6 });
      fx.burst('impact', { x, y: TOP + 0.5, z });
    } else fx.sound('bump', { volume: 0.4, pitch: 1.6 });
  }

  protected sync(dt: number, logic: ZaunLogic): void {
    const now = logic.clock.time;
    this.garden?.sync(logic.garden.owners);
    for (const pools of [this.posts, this.caps, this.rails]) pools?.recycle();
    for (const fencer of logic.fencers) this.syncFence(fencer, now, dt);
    for (const pools of [this.posts, this.caps, this.rails]) pools?.sweep();
    const { goat } = logic;
    const nibbles = goat.prey !== null;
    const hop = nibbles ? 0 : Math.abs(Math.sin(now * (now < goat.scaredUntil ? 16 : 7))) * 0.12;
    this.goat?.position.set(goat.x, TOP + hop, goat.z);
    if (this.goat) {
      this.goat.rotation.y = goat.heading;
      this.goat.rotation.x = nibbles ? 0.22 + Math.sin(now * 22) * 0.1 : 0;
    }
  }

  private syncFence(fencer: Fencer, now: number, dt: number): void {
    const { slot, posts } = fencer;
    const first = posts[0];
    for (const [index, post] of posts.entries()) {
      this.posts?.acquire(slot, index)?.position.set(post.x, TOP, post.z);
      const cap = this.caps?.acquire(slot, index);
      cap?.position.set(post.x, TOP + 0.8, post.z);
      // Der erste Pfosten hüpft, sobald man den Zaun an ihm schließen könnte.
      const calls = index === 0 && posts.length >= 3;
      cap?.scaling.setAll(calls ? 1.5 + Math.sin(now * 9) * 0.35 : 1);
      const next = posts[index + 1];
      if (next) this.stretch(this.rails?.acquire(slot, index), post, next);
    }
    const at = cornerAt(fencer);
    const last = posts.at(-1);
    const corner = this.corners.get(slot);
    corner?.position.set(at.x, TOP, at.z);
    corner?.setEnabled(!this.over);
    const ghost = this.ghosts.get(slot);
    const gap = last ? distance(last, at) : 0;
    const closes = first !== undefined && posts.length >= 3 && distance(first, at) < 0.1;
    const reaches = gap > 0.1 && gap <= R.maxSpan && (posts.length < R.maxPosts || closes);
    ghost?.setEnabled(reaches && !this.over);
    if (last && reaches) this.stretch(ghost, last, at);
    const figure = this.figures.get(slot);
    figure?.place(fencer.x, fencer.z, fencer.heading, TOP);
    figure?.show(walkerFigureState(fencer, now), dt, this.over);
  }

  private stretch(node: TransformNode | undefined, from: Point, to: Point): void {
    if (!node) return;
    node.position.set(from.x, TOP, from.z);
    node.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    node.scaling.z = distance(from, to);
  }
}

export const gartenzaun: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Gartenzaun(),
};
