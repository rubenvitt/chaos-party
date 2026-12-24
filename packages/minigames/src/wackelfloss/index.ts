/**
 * Wackelfloß (MG-021) – Ansicht: ein Floß aus Stämmen im Wildwasser, das sich sichtbar dorthin
 * neigt, wo alle stehen. Treibt ein Baumstamm heran, sieht man eineinhalb Sekunden vorher, von
 * welcher Seite. Ein Seilring um die Füße heißt festgekrallt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, fallHeight, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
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
import { FlossBot } from './bot.ts';
import { WACKELFLOSS_INFO as INFO } from './info.ts';
import { FLOSS_RULES as R, FlossLogic, type FlossEvent, type Rafter } from './logic.ts';

const RIVER = arenaLayout({ form: 'eckig', halfX: 7.6, halfZ: 5.2 });
const WATER = '#3fa9e0';
const WOOD = ['#b9793f', '#a86a35'] as const;
/** Höhe des Decks über dem Wasser und Neigung (rad) bei vollem Ausschlag. */
const DECK_Y = 0.75;
const LEAN = 0.16;
const LOGS = 7;
const MATT = { finish: 'matt', detail: 14 } as const;
const LYING = [0, 0, Math.PI / 2] as const;

const STREAM: readonly PropPart[] = [
  ['box', [RIVER.area.halfX * 2 - 2.6, 0.06, RIVER.area.halfZ * 2 - 2.6], WATER, [0, 0.05, 0]],
];
/** Schaumstreifen, die mit der Strömung ziehen. */
const FOAM: readonly PropPart[] = [
  ['box', [1.5, 0.03, 0.12], '#e8f8ff', [0, 0.1, 0], { emissive: 0.3 }],
  ['box', [0.8, 0.03, 0.1], '#e8f8ff', [0.7, 0.1, 0.3], { emissive: 0.3 }],
];
const RAFT: readonly PropPart[] = [
  ...Array.from({ length: LOGS }, (_, n): PropPart => {
    const thick = (R.halfZ * 2 + 0.3) / LOGS;
    const length = R.halfX * 2 + (n % 2 ? 0.7 : 0.3);
    const at = [0, -thick / 2, (n - (LOGS - 1) / 2) * thick];
    return ['cyl', [thick, thick, length], WOOD[n % 2] ?? WOOD[0], at, { ...MATT, rot: LYING }];
  }),
  ['box', [0.3, 0.1, R.halfZ * 2 + 0.2], '#e6c78b', [-3, 0, 0], MATT],
  ['box', [0.3, 0.1, R.halfZ * 2 + 0.2], '#e6c78b', [3, 0, 0], MATT],
  ['cyl', [0.12, 0.16, 2.2], '#8a5a3c', [-R.halfX + 0.1, 1.1, R.halfZ - 0.1], MATT],
  ['box', [0.9, 0.55, 0.05], '#e0233d', [-R.halfX + 0.6, 1.85, R.halfZ - 0.1], MATT],
];
/** Baumstamm quer zur Fahrt (+Z). */
const TRUNK: readonly PropPart[] = [
  ['cyl', [1, 1.1, 4.6], '#7a4a26', [0, 0, 0], { ...MATT, rot: LYING }],
  ['cyl', [0.9, 0.9, 0.06], '#e9c891', [2.32, 0, 0], { ...MATT, rot: LYING }],
  ['cyl', [0.9, 0.9, 0.06], '#e9c891', [-2.32, 0, 0], { ...MATT, rot: LYING }],
  ['cyl', [0.24, 0.3, 0.8], '#7a4a26', [0.9, 0.6, 0.2], MATT],
  ['ball', [0.7, 0.4, 0.6], '#5fae3f', [0.9, 1.05, 0.2], MATT],
];
const FISH: readonly PropPart[] = [
  ['ball', [0.36, 0.42, 0.8], '#ff8a1f', [0, 0, 0], { finish: 'lack', detail: 12 }],
  ['box', [0.08, 0.46, 0.3], '#ffc21f', [0, 0, -0.48], { rot: [0.5] }],
  ['ball', [0.42, 0.12, 0.12], '#1d1410', [0, 0.08, 0.26], { detail: 8 }],
];
const ROPE: readonly PropPart[] = [
  ['ring', [1.15, 0.16], '#e6c78b', [0, 0.1, 0], { detail: 24 }],
  ['ring', [1.15, 0.12], SLOT_COLOR, [0, 0.26, 0], { emissive: 0.4, detail: 24 }],
];

class Wackelfloss extends KitMinigame<FlossLogic, FlossEvent> {
  private props: Record<'raft' | 'trunk', TransformNode> | null = null;
  private foam: readonly TransformNode[] = [];
  private fish: NodePool<TransformNode> | null = null;
  private readonly ropes = new Map<Slot, TransformNode>();
  private passedAt = -9;
  private lastFrom = { x: -1, z: 0 };

  constructor() {
    super(INFO, 'floss', FlossLogic, FlossBot);
  }

  protected async build(stage: MinigameStage, _logic: FlossLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', RIVER, {
      position: { x: 0, y: 9.6, z: -11.4 },
      target: { x: 0, y: 0.6, z: -0.2 },
    });
    await buildArena(stage, RIVER, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('fluss'), STREAM, 'fluss', 0);
    await stage.pace();
    this.props = {
      raft: buildProp(stage, 'floss', RAFT, 0, { y: DECK_Y }),
      trunk: buildProp(stage, 'baumstamm', TRUNK, 0, { hidden: true }),
    };
    this.foam = Array.from({ length: 6 }, (_, n) => buildProp(stage, 'schaum', FOAM, n));
    this.fish = await propPool(stage, 'fisch', FISH, R.maxFish);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.ropes.set(slot, buildProp(stage, 'seil', ROPE, slot, { slotColor, hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FlossLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    if (input.type === 'press' && input.button === 'a') logic.grip(slot, true);
    if (input.type === 'release' && input.button === 'a') logic.grip(slot, false);
    return null;
  }

  protected override status(slot: Slot, logic: FlossLogic) {
    if (logic.rafter(slot)?.gripAt != null) return 'festgekrallt';
    return logic.log ? 'A: festkrallen!' : undefined;
  }

  protected override banner(logic: FlossLogic) {
    if (logic.log) return 'Baumstamm! Festkrallen!';
    return logic.clock.finale ? 'Stromschnellen!' : undefined;
  }

  protected onEvent(event: FlossEvent, fx: Sdk.MinigameFx, logic: FlossLogic): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'log': {
        fx.sound('tick', { pitch: 0.6 });
        return;
      }
      case 'fish':
        return;
      case 'fish-gone':
      case 'catch': {
        this.fish?.release(event.fish.id);
        const { x, z } = event.fish;
        if (event.type === 'fish-gone') {
          fx.burst('splash', { x, y: 0.2, z }, WATER);
          return;
        }
        fx.sound('coin', { volume: 0.5 });
        fx.burst('sparkle', { x, y: DECK_Y + 0.6, z });
        return;
      }
      case 'ram': {
        this.passedAt = logic.clock.time;
        this.lastFrom = { ...event.from };
        fx.sound('hit', { pitch: 0.7 });
        fx.shake(0.4);
        const at = { x: event.from.x * R.halfX, y: DECK_Y, z: event.from.z * R.halfZ };
        fx.burst('impact', at, '#e9c891');
        if (event.held.length > 0) fx.sound('score', { pitch: 1.2 });
        for (const who of event.held) fx.burst('stars', { x: who.x, y: DECK_Y + 1.4, z: who.z });
        return;
      }
      case 'bump': {
        fx.sound('bump', { volume: 0.5 });
        return;
      }
      case 'fall': {
        fx.sound('splash');
        fx.burst('splash', { x: event.who.x, y: 0.3, z: event.who.z }, WATER);
        return;
      }
      case 'back':
        fx.sound('pop', { volume: 0.4 });
    }
  }

  protected sync(dt: number, logic: FlossLogic): void {
    const now = logic.clock.time;
    const { tilt } = logic;
    const bob = Math.sin(now * 2.1) * 0.05;
    this.props?.raft.position.set(0, DECK_Y + bob, 0);
    this.props?.raft.rotation.set(tilt.z * LEAN, 0, -tilt.x * LEAN);
    const deckAt = (x: number, z: number) => DECK_Y + bob - (tilt.x * x + tilt.z * z) * LEAN;
    this.syncTrunk(logic, now);
    for (const [n, node] of this.foam.entries()) {
      const x = ((now * (2.6 + (n % 3) * 0.5) + n * 4.7) % 14) - 7;
      node.position.set(x, 0, n < 3 ? 3.9 + (n % 3) * 0.4 : -3.9 - (n % 3) * 0.4);
    }
    for (const { id, x, z, bornAt } of logic.fish) {
      const node = this.fish?.acquire(id);
      const age = now - bornAt;
      node?.position.set(x, deckAt(x, z) + 0.25 + Math.abs(Math.sin(age * 7)) * 0.3, z);
      node?.rotation.set(Math.sin(age * 14) * 0.35, id * 2.1 + age * 0.8, 0);
      node?.scaling.setAll(Math.min(1, age / 0.2 + 0.05));
    }
    for (const who of logic.rafters) this.syncRafter(who, deckAt(who.x, who.z), now, dt);
  }

  /** Der Stamm kommt genau zum Aufprall am Floß an und prallt danach zurück. */
  private syncTrunk({ log }: FlossLogic, now: number): void {
    const trunk = this.props?.trunk;
    if (!trunk) return;
    const since = now - this.passedAt;
    const from = log?.from ?? this.lastFrom;
    const edge = (from.x ? R.halfX : R.halfZ) + 0.7;
    const away = log ? ((log.hitAt - now) / R.warnS) * 5 : since * 4;
    trunk.setEnabled(!this.over && (log !== null || since < 0.9));
    const sink = log ? 0 : since * 0.9;
    trunk.position.set(from.x * (edge + away), 0.4 - sink, from.z * (edge + away));
    trunk.rotation.y = Math.atan2(-from.x, -from.z);
  }

  private syncRafter(who: Rafter, deck: number, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    const y = deck + fallHeight(who, now, 3);
    figure?.place(who.x, who.z, who.heading, y);
    const held = who.gripAt !== null;
    figure?.show({ ...walkerFigureState(who, now), ...(held && { moving: false }) }, dt, this.over);
    const rope = this.ropes.get(who.slot);
    rope?.setEnabled(held && !this.over);
    rope?.position.set(who.x, y, who.z);
  }
}

export const wackelfloss: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Wackelfloss(),
};
