/**
 * Lichterkette (MG-217) – Ansicht: ein Ring aus Glühlampen auf dem Dachboden, schräg von vorn. Eine
 * brennende Lampe zeigt Farbe und Symbol ihres Slots, vor dem Ausgehen flackert sie. Der eigene
 * Lichtpunkt ist ein hüpfendes Symbol mit weißem Ring um die gemeinte Lampe. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { Point } from '@chaos-party/minigame-kit';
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
  symbolPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KetteBot } from './bot.ts';
import { LICHTERKETTE_INFO as INFO } from './info.ts';
import {
  KETTE_ARENA as ARENA,
  KETTE_RULES as R,
  KetteLogic,
  type KetteEvent,
  type Runner,
} from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
const angleOf = (bulb: number) => Math.PI / 2 - (bulb / R.bulbs) * Math.PI * 2;
const spotOf = (bulb: number, radius: number = R.radius): Point => ({
  x: Math.cos(angleOf(bulb)) * radius,
  z: Math.sin(angleOf(bulb)) * radius,
});

const CABLE: readonly PropPart[] = [
  [
    'cyl',
    [R.radius * 2 + 1.7, R.radius * 2 + 1.7, 0.04],
    '#2a2440',
    [0, 0.03, 0],
    { ...MATT, detail: 48 },
  ],
  ['ring', [R.radius * 2, 0.12], '#3f9a5a', [0, 0.1, 0], { finish: 'lack', detail: 64 }],
];
const SOCKET: readonly PropPart[] = [['cyl', [0.6, 0.7, 0.2], '#5b6470', [0, 0.14, 0], MATT]];
const DARK: readonly PropPart[] = [
  ['ball', [0.62, 0.5, 0.62], '#8b90a8', [0, 0.42, 0], { finish: 'glanz', detail: 12 }],
];
const HALO: readonly PropPart[] = [
  ['ring', [1.15, 0.1], '#ffffff', [0, 0.2, 0], { emissive: 0.8, detail: 24 }],
];
const STAND: readonly PropPart[] = [
  ['cyl', [1.3, 1.5, 0.24], SLOT_COLOR, [0, 0.12, 0], { finish: 'lack', detail: 24 }],
];

class Lichterkette extends KitMinigame<KetteLogic, KetteEvent> {
  private lit: SlotPools | null = null;
  private dark: NodePool<TransformNode> | null = null;
  private readonly dots = new Map<Slot, { mark: TransformNode; halo: TransformNode }>();
  private readonly places = new Map<Slot, Point>();

  constructor() {
    super(INFO, 'kette', KetteLogic, KetteBot);
  }

  protected async build(stage: MinigameStage, _logic: KetteLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.98, targetY: 0.5 });
    await buildArena(stage, ARENA, { ort: 'dachboden', kulisse: true });
    buildParts(stage, stage.node('kabel', 'kabel', 0), CABLE, 'kabel', 0);
    const sockets = await mergedPool(stage, 'fassung', SOCKET, R.bulbs);
    for (let bulb = 0; bulb < R.bulbs; bulb++) {
      const { x, z } = spotOf(bulb);
      sockets.acquire(bulb).position.set(x, 0, z);
    }
    this.dark = await mergedPool(stage, 'lampe-aus', DARK, R.bulbs);
    const { players } = ctx;
    const bulb = { radius: 0.5, depth: 0.34, lying: true, emissive: 0.7 };
    this.lit = await SlotPools.create(players, (player) =>
      symbolPool(stage, 'lampe-an', player, bulb, 10),
    );
    const mark = { radius: 0.42, depth: 0.2, emissive: 0.6 };
    for (const [index, player] of players.entries()) {
      const { slot, color: slotColor } = player;
      const pool = await symbolPool(stage, 'lichtpunkt', player, mark, 1);
      const halo = buildProp(stage, 'lichtring', HALO, slot);
      this.dots.set(slot, { mark: pool.acquire(slot), halo });
      const sx = index % 2 === 0 ? -1 : 1;
      const at = { x: sx * 1.7, z: index < 2 ? 1.6 : -1.6 };
      this.places.set(slot, at);
      buildProp(stage, 'schaltpult', STAND, slot, { ...at, slotColor });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KetteLogic): KetteEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.light(slot) : logic.turn(slot);
  }

  protected override status(slot: Slot, logic: KetteLogic) {
    const runner = logic.runner(slot);
    return runner && logic.clock.time < runner.shortUntil ? 'Kurzschluss!' : undefined;
  }

  protected onEvent(event: KetteEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'turn') {
      fx.sound('whoosh', { volume: 0.3, pitch: 1.5 });
      return;
    }
    const { x, z } = spotOf(event.bulb);
    const at = { x, y: 0.9, z };
    const color = this.figures.get(event.slot)?.player.color;
    if (event.type === 'lit') {
      fx.sound(event.points >= R.maxPoints ? 'coin' : 'pop', { pitch: 0.8 + event.points * 0.15 });
      fx.burst(event.stolen ? 'stars' : 'sparkle', at, color);
    } else if (event.type === 'short') {
      fx.sound('buzz');
      fx.burst('impact', at, '#ffd43b');
      fx.shake(0.1);
    } else fx.sound('tick', { volume: 0.15, pitch: 0.7 });
  }

  protected sync(dt: number, logic: KetteLogic): void {
    const now = logic.clock.time;
    this.lit?.recycle();
    this.dark?.recycle();
    for (const [bulb, owner] of logic.bulbs.owners.entries()) {
      const { x, z } = spotOf(bulb);
      const blinks = logic.flickers(bulb) && Math.sin(now * 18) > 0.2;
      if (owner === 0 || blinks) this.dark?.acquire(bulb).position.set(x, 0, z);
      else this.lit?.acquire(owner, bulb)?.position.set(x, 0.26, z);
    }
    this.lit?.sweep();
    this.dark?.sweep();
    for (const runner of logic.runners) this.syncRunner(runner, logic, now, dt);
  }

  private syncRunner(runner: Runner, logic: KetteLogic, now: number, dt: number): void {
    const { slot, bulb, since, shortUntil } = runner;
    const short = now < shortUntil;
    const dot = this.dots.get(slot);
    const { x, z } = spotOf(bulb);
    // Mehrere Lichtpunkte auf einer Lampe: jeder schwebt auf seiner eigenen Höhe.
    const crowd = logic.runners.filter((other) => other.bulb === bulb && other.slot < slot).length;
    const land = Math.min(1, (now - since) / 0.12);
    const y = 1.05 + crowd * 0.75 + (1 - land) * 0.3;
    const shake = short ? Math.sin(now * 50) * 0.08 : 0;
    dot?.mark.position.set(x + shake, y, z);
    dot?.halo.position.set(x, 0.1 + crowd * 0.12, z);
    const at = this.places.get(slot);
    if (!at) return;
    const figure = this.figures.get(slot);
    figure?.place(at.x, at.z, Math.atan2(x - at.x, z - at.z), 0.24);
    figure?.show({ stunned: short, moving: false }, dt, this.over);
  }
}

export const lichterkette: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Lichterkette(),
};
