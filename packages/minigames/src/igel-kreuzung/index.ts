/**
 * Igel-Kreuzung (MG-014) – Ansicht: fünf Waldwege von oben. Igel laufen quer darüber, manche mit
 * Apfel auf den Stacheln. Wer sich einrollt, steckt in einer Kugel in Slot-Farbe.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, walkerFigureState } from '@chaos-party/minigame-kit';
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
import { IgelBot } from './bot.ts';
import { IGEL_KREUZUNG_INFO as INFO } from './info.ts';
import {
  IGEL_RULES as R,
  IgelLogic,
  type Hedgehog,
  type IgelEvent,
  type Tumbler,
} from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.3, halfZ: R.halfZ + 0.3 });
const APPLE_RED = '#e0233d';
const SPIKE = '#5b4030';
const MATT = { finish: 'matt', detail: 12 } as const;

/** Trampelpfade bis über den Rand hinaus, dazwischen Grasbüschel und Blätter. */
const PATHS: readonly PropPart[] = [
  ...R.lanes.map((z): PropPart => {
    return ['box', [R.spawnX * 2 + 1, 0.05, 1.25], '#c9a06a', [0, 0.02, z], MATT];
  }),
  ...R.lanes.flatMap((z, n): PropPart[] =>
    [-5.8, -0.6, 4.7].map((x, k): PropPart => {
      const color = (n + k) % 3 === 0 ? '#e8932f' : '#b98a52';
      return ['cyl', [0.3, 0.3, 0.03], color, [x + n * 0.37, 0.05, z + ((k % 3) - 1) * 0.36], MATT];
    }),
  ),
  ...R.lanes.slice(1).flatMap((z, n): PropPart[] =>
    [-5.2, 2.2].map((x): PropPart => {
      return [
        'cyl',
        [0, 0.5, 0.35],
        '#5e9a3a',
        [x + n * 0.6, 0.17, z - 0.87],
        { ...MATT, detail: 5 },
      ];
    }),
  ),
];
/** Igel, schaut nach +Z: Stachelkleid aus Kegeln, helles Gesicht, Nase. */
const HEDGEHOG: readonly PropPart[] = [
  ['ball', [0.9, 0.7, 1.05], '#7a5a44', [0, 0.36, -0.05], MATT],
  ['ball', [0.56, 0.48, 0.6], '#e8c79a', [0, 0.28, 0.42], MATT],
  ['ball', [0.16], '#1d1410', [0, 0.32, 0.74], { detail: 8 }],
  ['ball', [0.1], '#1d1410', [-0.15, 0.44, 0.62], { detail: 6 }],
  ['ball', [0.1], '#1d1410', [0.15, 0.44, 0.62], { detail: 6 }],
  ...[-0.36, 0.08].flatMap((z, row): PropPart[] =>
    [-0.85, 0, 0.85].map((lean): PropPart => {
      const at = [Math.sin(lean) * 0.46, 0.4 + Math.cos(lean) * 0.36, z];
      const rot = [-0.45, 0, -lean];
      return ['cyl', [0, 0.38, 0.5], row % 2 ? '#8a6a50' : SPIKE, at, { ...MATT, detail: 6, rot }];
    }),
  ),
];
const APPLE: readonly PropPart[] = [
  ['ball', [0.6, 0.54, 0.6], APPLE_RED, [0, 0.27, 0], { finish: 'lack', detail: 12 }],
  ['cyl', [0.05, 0.05, 0.22], '#5b3d22', [0, 0.6, 0], MATT],
  ['ball', [0.28, 0.05, 0.15], '#5fb840', [0.14, 0.64, 0], MATT],
];
/** Kugel ums eingerollte Spielerkind: durchscheinend, mit zwei Reifen zum Kullern. */
const SHELL: readonly PropPart[] = [
  ['ball', [R.ballRadius * 2.7], SLOT_COLOR, [], { alpha: 0.4, finish: 'glanz', detail: 18 }],
  ['ring', [R.ballRadius * 2.6, 0.14], SLOT_COLOR, [], { emissive: 0.4, detail: 28 }],
  ['ring', [R.ballRadius * 2.6, 0.14], '#ffffff', [], { rot: [Math.PI / 2], detail: 28 }],
];

class IgelKreuzung extends KitMinigame<IgelLogic, IgelEvent> {
  private pools: Record<'hedgehog' | 'apple', NodePool<TransformNode>> | null = null;
  private readonly shells = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'igel', IgelLogic, IgelBot);
  }

  protected async build(stage: MinigameStage, _logic: IgelLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ARENA, { zoom: 0.67 });
    await buildArena(stage, ARENA, { ort: 'wald', kulisse: true });
    buildParts(stage, stage.node('wege'), PATHS, 'wege', 0);
    await stage.pace();
    this.pools = {
      hedgehog: await propPool(stage, 'igel', HEDGEHOG, 14),
      apple: await propPool(stage, 'apfel', APPLE, 10),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.shells.set(
        slot,
        buildProp(stage, 'kullerkugel', SHELL, slot, { slotColor, hidden: true }),
      );
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: IgelLogic): IgelEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.roll(slot) : null;
  }

  protected override status(slot: Slot, logic: IgelLogic) {
    const who = logic.tumbler(slot);
    if (!who) return undefined;
    if (logic.isRolling(who)) return who.streak > 0 ? `Serie ×${who.streak}` : 'kullert …';
    return logic.clock.time < who.stunUntil ? 'autsch!' : undefined;
  }

  protected override banner(logic: IgelLogic) {
    return logic.clock.finale ? 'Feierabendverkehr!' : undefined;
  }

  protected onEvent(event: IgelEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'roll': {
        fx.sound('whoosh', { volume: 0.5 });
        return;
      }
      case 'apple': {
        const { who, points } = event;
        fx.sound('coin', { pitch: 0.8 + points * 0.25 });
        fx.burst('sparkle', { x: who.x, y: 1, z: who.z }, APPLE_RED);
        return;
      }
      case 'prick': {
        fx.sound('hit', { pitch: 1.4 });
        fx.burst('stars', { x: event.who.x, y: 1, z: event.who.z });
        return;
      }
      case 'gone': {
        this.pools?.hedgehog.release(event.hedgehog.id);
        this.pools?.apple.release(event.hedgehog.id);
      }
    }
  }

  protected sync(dt: number, logic: IgelLogic): void {
    for (const hedgehog of logic.hedgehogs) this.syncHedgehog(hedgehog, logic.clock.time);
    for (const who of logic.tumblers) this.syncTumbler(who, logic, dt);
  }

  private syncHedgehog({ id, x, z, dir, speed, apple }: Hedgehog, now: number): void {
    const node = this.pools?.hedgehog.acquire(id);
    const trot = Math.abs(Math.sin(now * speed * 4 + id)) * 0.08;
    node?.position.set(x, trot, z);
    if (node) node.rotation.y = (dir * Math.PI) / 2;
    if (apple) this.pools?.apple.acquire(id).position.set(x - dir * 0.05, 0.78 + trot, z);
    else this.pools?.apple.release(id);
  }

  private syncTumbler(who: Tumbler, logic: IgelLogic, dt: number): void {
    const now = logic.clock.time;
    const figure = this.figures.get(who.slot);
    const shell = this.shells.get(who.slot);
    const rolling = logic.isRolling(who) && !this.over;
    shell?.setEnabled(rolling);
    shell?.position.set(who.x, 0.8, who.z);
    shell?.rotation.set(now * 12, who.heading, 0);
    figure?.root.scaling.setAll(rolling ? 0.7 : 1);
    // Eingerollt purzelt die Figur in der Kugel mit.
    figure?.place(who.x, who.z, rolling ? now * 14 : who.heading, rolling ? 0.2 : 0);
    const state = walkerFigureState(who, now);
    const dizzy = now < who.rollUntil + R.dizzyS && who.rollUntil > 0 && !rolling;
    figure?.show({ ...state, dashing: rolling, stunned: state.stunned || dizzy }, dt, this.over);
  }
}

export const igelKreuzung: Sdk.MinigameModule = {
  info: INFO,
  create: () => new IgelKreuzung(),
};
