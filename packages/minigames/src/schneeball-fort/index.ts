/**
 * Schneeball-Fort (MG-062) – Ansicht: verschneite Lichtung von oben, vier runde Schneeforts mit
 * Mauern aus Ringen. Der Ball wächst in den Händen, der Pfeil zeigt, wohin er fliegt.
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
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import { isMoving } from '@chaos-party/minigame-kit';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { FortBot } from './bot.ts';
import { SCHNEEBALL_FORT_INFO as INFO } from './info.ts';
import { FORT_RULES as R, FortLogic, type Fort, type FortEvent } from './logic.ts';

const FIELD = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const SNOW = '#f4faff';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;

const GROUND: readonly PropPart[] = [
  ['box', [R.halfX * 2 - 0.2, 0.06, R.halfZ * 2 - 0.2], '#9cc4e8', [0, 0.04, 0], MATT],
];
const YARD: readonly PropPart[] = [
  ['disc', [R.wall * 2], SLOT_COLOR, [0, 0.09, 0], { ...MATT, detail: 32, alpha: 0.55 }],
];
/** Ein Ring der Mauer; drei übereinander, jeder steht für einen Treffer. */
const COURSE: readonly PropPart[] = [
  ['ring', [R.wall * 2, 0.42], SNOW, [0, 0, 0], { ...MATT, detail: 26, emissive: 0.15 }],
];
const BALL: readonly PropPart[] = [
  ['ball', [1], SNOW, [0, 0, 0], { ...MATT, emissive: 0.3 }],
  ['ring', [1.04, 0.1], '#3f78b5', [0, 0, 0], MATT],
];
const HAND: readonly PropPart[] = [
  ['ball', [1], SNOW, [0, 0, 0], { ...MATT, emissive: 0.3 }],
  ['ring', [1.02, 0.12], SLOT_COLOR, [0, 0, 0], { ...LACK, emissive: 0.4 }],
];
const ARROW: readonly PropPart[] = [
  ['box', [0.2, 0.05, 1.1], SLOT_COLOR, [0, 0, 1.15], { ...LACK, emissive: 0.5 }],
  ['cyl', [0, 0.6, 0.6], SLOT_COLOR, [0, 0, 1.95], { emissive: 0.5, detail: 3, rot: [1.57, 0.52] }],
];
const HEAP: readonly PropPart[] = [
  ['ball', [1.7, 1.3, 1.7], SNOW, [0, 0.3, 0], { ...MATT, emissive: 0.2 }],
  ['ball', [0.9], SNOW, [0.6, 0.2, 0.3], { ...MATT, emissive: 0.2 }],
];

type Camp = Record<'hand' | 'arrow' | 'heap', TransformNode> & {
  readonly wall: readonly TransformNode[];
};

class SchneeballFort extends KitMinigame<FortLogic, FortEvent> {
  private readonly camps = new Map<Slot, Camp>();
  private balls: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'fort', FortLogic, FortBot);
  }

  protected async build(stage: MinigameStage, logic: FortLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', FIELD, { zoom: 0.86 });
    await buildArena(stage, FIELD, { ort: 'wald', kulisse: true });
    buildProp(stage, 'schneefeld', GROUND, 0);
    this.balls = await propPool(stage, 'schneeball', BALL, 8);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const fort = logic.fort(slot);
      const [x, z] = [fort?.homeX ?? 0, fort?.homeZ ?? 0];
      await stage.pace();
      buildProp(stage, 'forthof', YARD, slot, { x, z, slotColor });
      this.camps.set(slot, {
        wall: Array.from({ length: R.bricks }, (_, n) =>
          buildProp(stage, 'schneemauer', COURSE, slot * 10 + n, { x, y: 0.22 + n * 0.34, z }),
        ),
        hand: buildProp(stage, 'handball', HAND, slot, { slotColor, hidden: true }),
        arrow: buildProp(stage, 'wurfpfeil', ARROW, slot, { slotColor, hidden: true }),
        heap: buildProp(stage, 'schneehaufen', HEAP, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FortLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    if (input.type === 'release') return input.button === 'b' ? logic.stopForming(slot) : null;
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.throwBall(slot) : logic.form(slot);
  }

  protected override status(slot: Slot, logic: FortLogic) {
    const fort = logic.fort(slot);
    if (!fort) return undefined;
    if (logic.isBuried(fort)) return 'eingeschneit!';
    const size = logic.size(fort);
    if (size <= 0) return undefined;
    if (size < R.minSize) return 'nur Pulver';
    return `Ball zählt ${String(Math.max(1, Math.round(size * R.maxPoints)))}`;
  }

  protected onEvent(event: FortEvent, fx: Sdk.MinigameFx): void {
    const { who } = event;
    const at = { x: who.x, y: 0.8, z: who.z };
    switch (event.type) {
      case 'form': {
        fx.sound('tick', { volume: 0.2, pitch: 0.7 });
        return;
      }
      case 'puff': {
        fx.sound('pop', { volume: 0.25, pitch: 0.6 });
        fx.burst('dust', at, SNOW);
        return;
      }
      case 'throw': {
        fx.sound('whoosh', { volume: 0.45, pitch: 1.6 - event.size * 0.9 });
        return;
      }
      case 'wall':
      case 'crash': {
        const { x, z } = event.ball;
        const heavy = event.type === 'crash';
        fx.sound('bump', { volume: heavy ? 0.7 : 0.35, pitch: heavy ? 0.7 : 1.3 });
        fx.burst('dust', { x, y: 0.6, z }, SNOW);
        return;
      }
      case 'hit': {
        fx.sound('hit', { pitch: 1.3 - event.points * 0.15 });
        fx.sound('coin', { volume: 0.4 });
        fx.burst('splash', at, SNOW);
        fx.shake(0.06 * event.points);
      }
    }
  }

  protected sync(dt: number, logic: FortLogic): void {
    const live = new Set<number>();
    for (const { id, size, x, z } of logic.balls) {
      live.add(id);
      const node = this.balls?.acquire(id);
      const radius = logic.radiusFor(size);
      node?.position.set(x, 0.75, z);
      node?.scaling.setAll(radius * 2);
    }
    this.balls?.retain(live);
    for (const fort of logic.forts) this.syncOne(fort, dt, logic);
  }

  private syncOne(fort: Fort, dt: number, logic: FortLogic): void {
    const camp = this.camps.get(fort.slot);
    const figure = this.figures.get(fort.slot);
    if (!camp || !figure) return;
    const { heading, x, z } = fort;
    const buried = logic.isBuried(fort) && !this.over;
    for (const [n, course] of camp.wall.entries()) course.setEnabled(n < fort.wall);
    const size = logic.size(fort);
    const holds = size > 0 && !buried && !this.over;
    const radius = logic.radiusFor(size) * (size < R.minSize ? 0.7 : 1);
    camp.hand.setEnabled(holds);
    const reach = 0.45 + radius;
    camp.hand.position.set(x + Math.sin(heading) * reach, 1, z + Math.cos(heading) * reach);
    camp.hand.scaling.setAll(radius * 2);
    camp.arrow.setEnabled(!buried && !this.over);
    camp.arrow.position.set(x, 0.16, z);
    camp.arrow.rotation.y = heading;
    camp.heap.setEnabled(buried);
    camp.heap.position.set(x, 0, z);
    figure.place(x, z, this.over ? Math.PI : heading, 0.06);
    const forming = fort.formingSince !== null;
    figure.show({ stunned: buried, moving: !forming && isMoving(fort) }, dt, this.over);
  }
}

export const schneeballFort: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchneeballFort(),
};
