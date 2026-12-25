/**
 * Busch-Versteck (MG-170) – Ansicht: Lichtung schräg von oben voller gleicher Büsche. Die
 * Versteckten sitzen als Figuren am Rand, damit niemand verraten wird, wer wo steckt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving, isStunned } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  createCamera,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SlotFigure,
  SoloMinigame,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BushBot } from './bot.ts';
import { BUSCH_VERSTECK_INFO as INFO } from './info.ts';
import { BUSH_RULES as R, BushLogic, type BushEvent } from './logic.ts';

const MEADOW = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.3, halfZ: R.halfZ + 1.1 });
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
/** Die Bank der Versteckten steht hinter der Wiese. */
const BENCH_Z = R.halfZ + 1.25;

const LAWN: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 0.4, 0.05, R.halfZ * 2 + 0.6], '#cfe39a', [0, 0.03, -0.3], MATT],
];
const BUSH: readonly PropPart[] = [
  ['ball', [1.15, 0.95, 1.1], '#3f8f46', [0, 0.5, 0], MATT],
  ['ball', [0.75, 0.65, 0.7], '#57a852', [-0.4, 0.38, -0.2], MATT],
  ['ball', [0.7, 0.62, 0.7], '#57a852', [0.42, 0.4, -0.15], MATT],
  ['ball', [0.6, 0.55, 0.6], '#6cbc5f', [0.05, 0.85, -0.1], MATT],
];
const BERRY: readonly PropPart[] = [
  ['ball', [0.3], '#d6336c', [-0.14, 0.16, 0], { ...LACK, emissive: 0.35 }],
  ['ball', [0.3], '#d6336c', [0.14, 0.16, 0.05], { ...LACK, emissive: 0.35 }],
  ['ball', [0.28], '#d6336c', [0.01, 0.34, 0.02], { ...LACK, emissive: 0.35 }],
];
const BIRD: readonly PropPart[] = [
  ['ball', [0.34, 0.28, 0.44], '#4dabf7', [0, 0.14, 0], LACK],
  ['ball', [0.22], '#4dabf7', [0, 0.34, -0.18], LACK],
  ['cyl', [0, 0.09, 0.16], '#ff9a3c', [0, 0.33, -0.34], { ...LACK, rot: [-Math.PI / 2] }],
];
const RUSTLE: readonly PropPart[] = [-1, 0, 1].map((n): PropPart => {
  const look = { emissive: 0.5, rot: [0, 0, -n * 0.6] };
  return ['box', [0.1, 0.4, 0.06], '#ffffff', [n * 0.42, 1.5 - Math.abs(n) * 0.1, 0], look];
});
const HEDGEHOG: readonly PropPart[] = [
  ['ball', [0.8, 0.55, 0.9], '#7a5230', [0, 0.28, 0], MATT],
  ['cyl', [0, 0.32, 0.4], '#e9c79a', [0, 0.25, -0.52], { ...MATT, rot: [-Math.PI / 2] }],
  ['ball', [0.12], '#2b2b3a', [0, 0.25, -0.72], LACK],
  ...[-2, -1, 0, 1, 2].map((n): PropPart => {
    return [
      'cyl',
      [0, 0.16, 0.4],
      '#5b3d22',
      [n * 0.15, 0.6, 0.05],
      { ...MATT, rot: [0, 0, -n * 0.3] },
    ];
  }),
];
const BENCH: readonly PropPart[] = [
  ['box', [6.4, 0.16, 0.7], '#a8784a', [0, 0.42, 0], MATT],
  ['box', [0.2, 0.4, 0.6], '#7a5230', [-2.8, 0.2, 0], MATT],
  ['box', [0.2, 0.4, 0.6], '#7a5230', [2.8, 0.2, 0], MATT],
];

class BuschVersteck extends SoloMinigame<BushLogic, BushEvent> {
  private bushes: readonly TransformNode[] = [];
  private birds: NodePool<TransformNode> | null = null;
  private rustles: NodePool<TransformNode> | null = null;
  private berries: NodePool<TransformNode> | null = null;
  private hedgehog: TransformNode | null = null;

  constructor() {
    super(INFO, 'busch', BushLogic, BushBot);
  }

  protected async build(stage: MinigameStage, logic: BushLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', MEADOW, { zoom: 0.82, targetY: 0.2 });
    await buildArena(stage, MEADOW, { ort: 'wald', kulisse: true });
    buildProp(stage, 'lichtung', LAWN, 0);
    buildProp(stage, 'bank', BENCH, 0, { z: BENCH_Z, compact: true });
    const pool = await compactPool(stage, 'busch', BUSH, logic.bushes.length);
    this.bushes = logic.bushes.map(({ id }) => pool.acquire(id));
    this.berries = await mergedPool(stage, 'beere', BERRY, R.berries);
    this.birds = await compactPool(stage, 'vogel', BIRD, 3);
    this.rustles = await mergedPool(stage, 'rascheln', RUSTLE, 5);
    this.hedgehog = buildProp(stage, 'igel', HEDGEHOG, 0, { hidden: true, compact: true });
    for (const player of ctx.players) {
      const solo = logic.isSolo(player.slot);
      const options = solo ? { ringRadius: 0.5 } : {};
      const figure = await SlotFigure.create(stage, player, options);
      if (!solo) {
        figure.root.scaling.scaleInPlace(0.8);
        const index = logic.rest.indexOf(player.slot);
        figure.place((index - (logic.rest.length - 1) / 2) * 2, BENCH_Z, Math.PI, 0.5);
      }
      this.figures.set(player.slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BushLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: BushLogic) {
    const pricked = slot === logic.solo && isStunned(logic.seeker, logic.clock.time);
    return pricked ? 'Igel, aua!' : undefined;
  }

  protected onEvent(event: BushEvent, fx: Sdk.MinigameFx, logic: BushLogic): void {
    switch (event.type) {
      case 'berry': {
        fx.sound('pop', { volume: 0.4, pitch: 1.3 });
        return;
      }
      case 'rustle': {
        fx.sound('pop', { volume: 0.4, pitch: 1.3 });
        return;
      }
      case 'miss': {
        fx.sound('whoosh', { volume: 0.3 });
        return;
      }
      case 'hedgehog': {
        this.hedgehog?.position.set(event.at.x, 1, event.at.z);
        fx.sound('buzz');
        fx.burst('stars', { x: logic.seeker.x, y: 1.4, z: logic.seeker.z });
        return;
      }
      case 'found': {
        fx.sound('score');
        fx.burst('confetti', { x: event.at.x, y: 1, z: event.at.z });
        fx.shake(0.12);
      }
    }
  }

  protected sync(dt: number, logic: BushLogic): void {
    const now = logic.clock.time;
    const perched = new Set<number>();
    const noisy = new Set<number>();
    for (const bush of logic.bushes) {
      const node = this.bushes[bush.id];
      const rustles = logic.rustles(bush) && !this.over;
      const hop = isMoving(bush) ? Math.abs(Math.sin(now * 7 + bush.id)) * 0.18 : 0;
      node?.position.set(bush.x, hop, bush.z);
      node?.rotation.set(0, bush.id * 1.3, rustles ? Math.sin(now * 40) * 0.16 : 0);
      if (rustles) {
        noisy.add(bush.id);
        this.rustles?.acquire(bush.id).position.set(bush.x, 0, bush.z);
      }
      if (!logic.hasBirds(bush) || this.over) continue;
      perched.add(bush.id);
      this.birds?.acquire(bush.id).position.set(bush.x, 1.1, bush.z);
    }
    this.birds?.retain(perched);
    this.rustles?.retain(noisy);
    const ripe = new Set<number>();
    for (const { id, readyAt, x, z } of logic.berries) {
      if (now < readyAt) continue;
      ripe.add(id);
      this.berries?.acquire(id).position.set(x, 0.05, z);
    }
    this.berries?.retain(ripe);
    const { seeker } = logic;
    const pricked = isStunned(seeker, now) && !this.over;
    this.hedgehog?.setEnabled(pricked);
    const figure = this.figures.get(logic.solo);
    figure?.place(seeker.x, seeker.z, this.over ? Math.PI : seeker.heading);
    figure?.show({ stunned: pricked, moving: isMoving(seeker) }, dt, this.over);
    for (const slot of logic.rest) {
      this.figures.get(slot)?.show({ stunned: false, moving: false }, dt, this.over);
    }
  }
}

export const buschVersteck: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BuschVersteck(),
};
