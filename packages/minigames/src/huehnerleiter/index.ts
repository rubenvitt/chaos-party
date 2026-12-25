/**
 * Hühnerleiter (MG-119) – Ansicht: vier breite Sitzstangen übereinander, unten der Trog. Die alte
 * Henne sitzt gut sichtbar auf ihrer Stange. Beim Fressen hüpfen alle auf ihre Stange; wer nicht
 * allein sitzt, plumpst wieder herunter.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  VoteMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LeiterBot } from './bot.ts';
import { HUEHNERLEITER_INFO as INFO } from './info.ts';
import { LeiterLogic, RUNGS, type LeiterEvent, type Rung } from './logic.ts';

const YARD = arenaLayout({ form: 'eckig', halfX: 6.2, halfZ: 3.4 });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const BACK = 1.5;
const rungY = (rung: Rung) => 0.55 + (Number(rung) - 1) * 1.65;

const COOP: readonly PropPart[] = [
  ['cyl', [0.24, 0.28, 7.9], '#8a5a3c', [-5, 3.95, 0], MATT],
  ['cyl', [0.24, 0.28, 7.9], '#8a5a3c', [5, 3.95, 0], MATT],
  ['box', [11.4, 0.2, 1.6], '#e8574d', [0, 8, 0], { ...MATT, rot: [-0.25] }],
  ...RUNGS.flatMap((rung, n): PropPart[] => [
    [
      'cyl',
      [0.24, 0.24, 10.2],
      '#c98b4f',
      [0, rungY(rung) - 0.12, 0],
      { ...MATT, rot: [0, 0, Math.PI / 2] },
    ],
    // Rechts am Pfosten so viele Knöpfe wie die Nummer der Sprosse am Handy.
    ...Array.from({ length: n + 1 }, (_, k): PropPart => {
      return ['ball', [0.32], '#ffd43b', [5.5 + k * 0.36, rungY(rung), 0], LACK];
    }),
  ]),
];
const TROUGH: readonly PropPart[] = [
  ['box', [4.2, 0.5, 1], '#9fb3bf', [0, 0.25, 0], MATT],
  ['box', [3.9, 0.1, 0.8], '#f2c94c', [0, 0.5, 0], MATT],
];
const CORN: readonly PropPart[] = [
  ['ball', [0.34, 0.3, 0.34], '#ffd43b', [0, 0, 0], { ...LACK, emissive: 0.3 }],
];
const HEN: readonly PropPart[] = [
  ['ball', [1.5, 1.2, 1.1], '#a0522d', [0, 0.6, 0], MATT],
  ['ball', [0.72], '#a0522d', [-0.55, 1.35, -0.1], MATT],
  ['box', [0.4, 0.26, 0.12], '#e0233d', [-0.55, 1.75, -0.1], LACK],
  ['cyl', [0, 0.24, 0.32], '#ff7a00', [-0.6, 1.3, -0.52], { ...LACK, rot: [-Math.PI / 2] }],
  ['ball', [0.12], '#1d1410', [-0.72, 1.45, -0.42], LACK],
  ['ball', [0.12], '#1d1410', [-0.4, 1.45, -0.42], LACK],
  ['ball', [0.7, 0.8, 0.4], '#7a3b1d', [0.75, 0.95, 0], MATT],
];

class Huehnerleiter extends VoteMinigame<'klettern' | 'fressen', LeiterEvent, LeiterLogic> {
  private hen: TransformNode | null = null;
  private corn: NodePool<TransformNode> | null = null;
  private dropped = false;

  constructor() {
    super(INFO, 'leiter', LeiterLogic, LeiterBot);
  }

  protected async build(stage: MinigameStage, _logic: LeiterLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', YARD, { zoom: 0.92, targetY: 3.6 });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    buildProp(stage, 'huehnerleiter', COOP, 0, { z: BACK });
    buildProp(stage, 'futtertrog', TROUGH, 0, { z: -2.7 });
    await stage.pace();
    this.hen = buildProp(stage, 'alte-henne', HEN, 0, { x: 3.7, z: BACK });
    this.corn = await mergedPool(stage, 'korn', CORN, 14);
    await this.seat(stage, ctx, (index, count) => ({
      x: (index - (count - 1) / 2) * 1.75 - 0.6,
      z: -0.6,
    }));
    this.buildTimer(stage, 5, { y: 0.2, z: -4.8 });
  }

  protected override banner(logic: LeiterLogic) {
    if (logic.phase !== 'klettern') return undefined;
    return logic.finale ? 'Doppeltes Futter!' : 'Auf welche Sprosse?';
  }

  protected show(event: LeiterEvent | { type: 'phase' }, fx: Sdk.MinigameFx, logic: LeiterLogic) {
    if (event.type === 'climb') {
      fx.sound('go', { volume: 0.4 });
      this.dropped = false;
      for (const slot of logic.slots) this.send(slot, logic);
    } else if (event.type === 'feed') {
      fx.sound('whoosh');
      for (const [slot, rung] of logic.shown) {
        const x = this.homes.get(slot)?.x ?? 0;
        if (rung) this.send(slot, logic, { x, y: rungY(rung), z: BACK - 0.1 });
      }
    }
  }

  protected sync(dt: number, logic: LeiterLogic): void {
    const feeding = logic.phase === 'fressen';
    if (feeding && !this.dropped && logic.since > 0.75) this.settle(logic);
    this.hen?.setEnabled(logic.round >= 0);
    this.hen?.position.set(3.7, rungY(logic.hen), BACK - 0.1);
    this.corn?.recycle();
    let key = 0;
    for (const slot of logic.slots) {
      const place = logic.fed.indexOf(slot);
      const spot = this.spotOf(slot, logic);
      const fallen = this.dropped && place < 0 && logic.shown.get(slot) != null;
      this.stand(slot, logic, dt, { stunned: feeding && fallen });
      if (!this.dropped || place < 0) continue;
      for (let n = 0; n < logic.corn(place); n++) {
        const at = {
          x: spot.x + 0.75 + (n % 2) * 0.36,
          y: spot.y + 0.2 + Math.floor(n / 2) * 0.32,
        };
        this.corn?.acquire(key++).position.set(at.x, at.y, spot.z - 0.3);
      }
    }
    this.corn?.sweep();
    this.syncTimer(logic);
  }

  /** Nach dem Hinaufhüpfen: Futter für die einen, Plumps für die anderen. */
  private settle(logic: LeiterLogic): void {
    const fx = this.ctx?.fx;
    this.dropped = true;
    for (const [slot, rung] of logic.shown) {
      if (rung === null) continue;
      const { x, y, z } = this.spotOf(slot, logic);
      if (logic.fed.includes(slot)) {
        fx?.sound('coin', { pitch: 1.2 - Number(rung) * 0.08 });
        fx?.burst('sparkle', { x, y: y + 1, z });
      } else {
        fx?.sound('fall', { volume: 0.5 });
        fx?.burst('dust', { x, y: y + 0.6, z });
        this.send(slot, logic);
      }
    }
  }
}

export const huehnerleiter: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Huehnerleiter(),
};
