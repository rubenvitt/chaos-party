/**
 * Schafe ins Gatter (MG-185) – Ansicht: Die Kamera folgt den Hirten über die Weide. Rechts der Zaun
 * mit dem offenen Tor, dahinter sammeln sich die Schafe.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  CoopMinigame,
  createCamera,
  type KitCamera,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { FlockBot } from './bot.ts';
import { SCHAFE_GATTER_INFO as INFO } from './info.ts';
import { FLOCK_RULES as R, FlockLogic, type FlockEvent } from './logic.ts';

const PASTURE = arenaLayout({ form: 'eckig', halfX: R.halfX + 2.2, halfZ: R.halfZ });
const WOOL = { finish: 'matt', detail: 12 } as const;
const WOOD = { finish: 'matt' } as const;
/** So viele Schafe sind im Gatter höchstens zu sehen. */
const SHOWN = 15;

const sheep = (wool: string): readonly PropPart[] => [
  ['ball', [0.95, 0.8, 1.25], wool, [0, 0.72, 0], WOOL],
  ['ball', [0.5, 0.42, 0.5], wool, [0, 1.12, 0.52], WOOL],
];
const face = (skin: string): readonly PropPart[] => [
  ['ball', [0.42, 0.5, 0.42], skin, [0, 0.92, 0.76], WOOL],
  ['ball', [0.6, 0.14, 0.2], skin, [0, 1.02, 0.62], WOOL],
  ['box', [0.62, 0.42, 0.14], skin, [0, 0.2, 0.34], WOOL],
  ['box', [0.62, 0.42, 0.14], skin, [0, 0.2, -0.34], WOOL],
];
const WHITE: readonly PropPart[] = [...sheep('#fffaf0'), ...face('#3b3440')];
const BLACK: readonly PropPart[] = [
  ...sheep('#4a4458'),
  ...face('#ffd9b0'),
  ['ball', [0.24], '#ffd43b', [0, 0.62, 0.92], { finish: 'lack', emissive: 0.4 }],
];
const rail = (from: number, to: number, y: number): PropPart => {
  return ['box', [0.12, 0.14, to - from], '#ffffff', [R.gateX, y, (from + to) / 2], WOOD];
};
const FENCE: readonly PropPart[] = [
  ...[0.4, 0.8].flatMap((y) => [rail(-R.halfZ, -R.gateZ, y), rail(R.gateZ, R.halfZ, y)]),
  ...[-R.halfZ, -3.2, 3.2, R.halfZ].map((z): PropPart => {
    return ['box', [0.2, 1.1, 0.2], '#c98b4f', [R.gateX, 0.5, z], WOOD];
  }),
  ['box', [0.3, 2.1, 0.3], '#e8574d', [R.gateX, 1, -R.gateZ], WOOD],
  ['box', [0.3, 2.1, 0.3], '#e8574d', [R.gateX, 1, R.gateZ], WOOD],
  ['box', [4.2, 0.05, R.halfZ * 2], '#d9b86a', [R.gateX + 2.1, 0.03, 0], WOOD],
];

class SchafeGatter extends CoopMinigame<FlockLogic, FlockEvent> {
  private white: NodePool<TransformNode> | null = null;
  private black: NodePool<TransformNode> | null = null;
  private dust: NodePool<TransformNode> | null = null;
  private view: KitCamera | null = null;

  constructor() {
    super(INFO, 'gatter', FlockLogic, FlockBot);
  }

  protected async build(stage: MinigameStage) {
    this.view = createCamera(stage, 'verfolger', PASTURE, { zoom: 0.92 });
    await buildArena(stage, PASTURE, { ort: 'wald', kulisse: true });
    buildProp(stage, 'gatterzaun', FENCE, 0, { compact: true });
    this.white = await compactPool(stage, 'schaf', WHITE, 24);
    this.black = await compactPool(stage, 'schwarzes-schaf', BLACK, 5);
    this.dust = await mergedPool(
      stage,
      'schreckring',
      [
        [
          'ring',
          [R.scared.radius * 2, 0.08],
          '#ff6b3c',
          [0, 0.05, 0],
          { emissive: 0.6, detail: 36 },
        ],
      ],
      4,
    );
    await this.addFigures(stage, { ringRadius: 0.55 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: FlockLogic) {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: FlockLogic) {
    const who = logic.shepherd(slot);
    return who && logic.runs(who) ? 'rennt' : undefined;
  }

  protected onEvent(event: FlockEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'home': {
        const { black, x, z } = event.sheep;
        fx.sound('score', { pitch: black ? 1.4 : 1 });
        fx.burst(black ? 'confetti' : 'sparkle', { x, y: 1, z }, '#ffe14d');
        return;
      }
      case 'spook': {
        fx.sound('buzz', { volume: 0.6 });
        fx.burst('smoke', { x: R.gateX, y: 0.8, z: 0 });
        return;
      }
      case 'scare': {
        fx.sound('bump', { volume: 0.3, pitch: 1.7 });
        fx.burst('dust', { x: event.sheep.x, y: 0.3, z: event.sheep.z });
      }
    }
  }

  protected sync(dt: number, logic: FlockLogic): void {
    const now = logic.clock.time;
    this.view?.follow([...logic.shepherds, { x: 4, z: 0 }, { x: -4, z: 0 }], dt);
    for (const pool of [this.white, this.black, this.dust]) pool?.recycle();
    for (const { black, heading, id, vx, vz, x, z } of logic.sheep) {
      const node = (black ? this.black : this.white)?.acquire(id);
      const hop = Math.hypot(vx, vz) > 1 ? Math.abs(Math.sin(now * 13 + id)) * 0.18 : 0;
      node?.position.set(x, hop, z);
      node?.rotation.set(0, heading, 0);
    }
    for (let n = 0; n < Math.min(logic.penned, SHOWN); n++) {
      const node = this.white?.acquire(1000 + n);
      const z = ((n % 5) - 2) * 1.6 + (Math.floor(n / 5) % 2) * 0.5;
      node?.position.set(R.gateX + 1.1 + Math.floor(n / 5) * 1.25, 0, z);
      node?.rotation.set(0, Math.PI + Math.sin(n * 2.3) * 0.9, 0);
    }
    for (const who of logic.shepherds) {
      const runs = logic.runs(who);
      this.pose(who.slot, who, { stunned: false, moving: isMoving(who) }, dt);
      if (runs && !this.over) this.dust?.acquire(who.slot).position.set(who.x, 0, who.z);
    }
    for (const pool of [this.white, this.black, this.dust]) pool?.sweep();
  }
}

export const schafeGatter: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchafeGatter(),
};
