/**
 * Klopapier-Abhang (MG-086) – Ansicht: schräg von hinten den Hang hinunter. Die Rollen werden
 * sichtbar dünner, ihr Papier bleibt in Slot-Farbe liegen, und wer es aufwickelt, räumt es weg.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  goalArch,
  GroupView,
  KitMinigame,
  type MinigameStage,
  NodePool,
  type PropPart,
  propPool,
  showAt,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KloBot } from './bot.ts';
import { KLOPAPIER_ABHANG_INFO as INFO } from './info.ts';
import { KLO_RULES as R, KloLogic, PAPER_COLS, type KloEvent, type Roll } from './logic.ts';

const HILL = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.4, halfZ: 9 });
const NEAR = -8.6;
const FAR = 8.8;
const TILE_GAP = 4;
const SMALL = 0.8;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const FLAT = [0, 0, Math.PI / 2];

/** Rolle mit Durchmesser 1 in Laufrichtung, das Spiel macht sie dicker und dünner. */
const ROLL: readonly PropPart[] = [
  ['cyl', [1, 1, 0.95], '#ffffff', [0, 0, 0], { ...MATT, detail: 20, rot: FLAT }],
  ['cyl', [0.8, 0.8, 0.98], SLOT_COLOR, [0, 0, 0], { ...MATT, detail: 18, rot: FLAT }],
  ['cyl', [0.36, 0.36, 1.02], '#a9794a', [0, 0, 0], { ...MATT, rot: FLAT }],
  ['box', [0.97, 0.08, 0.3], '#dfe6ee', [0, 0.48, 0], MATT],
];
const PAPER: readonly PropPart[] = [
  ['box', [R.cell.width * 0.94, 0.03, R.cell.length], '#ffffff', [0, 0.03, 0], MATT],
  ['box', [R.cell.width * 0.5, 0.035, R.cell.length * 0.96], SLOT_COLOR, [0, 0.032, 0], MATT],
];
const PEBBLES: readonly PropPart[] = [
  ['ball', [0.5, 0.3, 0.42], '#8f9aa8', [-0.12, 0.1, 0], MATT],
  ['ball', [0.36, 0.24, 0.34], '#707b88', [0.26, 0.09, 0.12], MATT],
];
const STUMP: readonly PropPart[] = [
  ['cyl', [0.95, 1.15, 0.8], '#ff8c42', [0, 0.4, 0], LACK],
  ['cyl', [0.72, 0.72, 0.05], '#fff3d6', [0, 0.82, 0], LACK],
];
/** Fugen im Hang: An ihnen sieht man das Tempo. */
const SEAM: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 1, 0.02, 0.1], '#8fd3e8', [0, 0.02, 0], MATT],
];

class KlopapierAbhang extends KitMinigame<KloLogic, KloEvent> {
  private readonly view = new GroupView({ ahead: 2.6, lead: 3.5 });
  private readonly rolls = new Map<Slot, TransformNode>();
  private readonly paper = new Map<Slot, NodePool<TransformNode>>();
  private pebbles: NodePool<TransformNode> | null = null;
  private stumps: NodePool<TransformNode> | null = null;
  private seams: NodePool<TransformNode> | null = null;
  private goal: TransformNode | null = null;

  constructor() {
    super(INFO, 'klopapier', KloLogic, KloBot);
  }

  protected async build(stage: MinigameStage, _logic: KloLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', HILL, { zoom: 0.68 });
    await buildArena(stage, HILL, { ort: 'bad', kulisse: true });
    this.seams = await propPool(stage, 'hangfuge', SEAM, 5);
    this.pebbles = await propPool(stage, 'kiesel', PEBBLES, 7);
    this.stumps = await propPool(stage, 'stumpf', STUMP, 7);
    this.goal = buildProp(stage, 'zielbogen', goalArch(10, 4.2), 0, { hidden: true });
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const pool = new NodePool(() => {
        return buildProp(stage, 'papierbahn', PAPER, stage.count, { slotColor });
      });
      await pool.warm(stage, 12);
      this.paper.set(slot, pool);
      this.rolls.set(slot, buildProp(stage, 'klorolle', ROLL, slot, { slotColor }));
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.95 });
      figure.root.scaling.scaleInPlace(SMALL);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KloLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: KloLogic) {
    const me = logic.roll(slot);
    if (!me) return undefined;
    if (logic.clock.time < me.wobbleUntil) return 'stolpert';
    if (me.resting) return 'Stick anstupsen';
    if (me.winding) return 'wickelt auf';
    if (me.paper <= 0) return 'leer!';
    return me.paper < 0.25 ? 'fast leer' : undefined;
  }

  protected onEvent(event: KloEvent, fx: Sdk.MinigameFx, logic: KloLogic): void {
    if (event.type === 'paper') return;
    const me = logic.roll(event.slot);
    const at = { x: me?.x ?? 0, y: 0.4, z: this.view.place(me?.distance ?? 0) };
    switch (event.type) {
      case 'flatten':
        fx.sound('tick', { volume: 0.4, pitch: 0.7 });
        fx.burst('dust', at);
        return;
      case 'trip':
        fx.sound('bump', { volume: 0.6, pitch: 1.3 });
        fx.burst('dust', at);
        return;
      case 'crash':
        fx.sound('hit', { volume: 0.7 });
        fx.burst('impact', at);
        fx.shake(0.1);
        return;
      case 'wind':
        fx.sound('whoosh', { volume: 0.35, pitch: 1.4 });
        return;
      case 'empty':
        fx.sound('lose', { volume: 0.5 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: KloLogic, stage: MinigameStage): void {
    const { view } = this;
    view.update(logic.rolls, dt, stage.ctx.testMode || dt === 0);
    const inView = (at: number) => view.place(at) > NEAR && view.place(at) < FAR;
    const seams = new Set<number>();
    for (let n = Math.ceil((view.anchor + NEAR) / TILE_GAP); inView(n * TILE_GAP); n++) {
      seams.add(n);
      this.seams?.acquire(n).position.set(0, 0, view.place(n * TILE_GAP));
    }
    this.seams?.retain(seams);
    const [pebbles, stumps] = [new Set<number>(), new Set<number>()];
    for (const { at, flat, id, stump, x } of logic.bumps) {
      if (!inView(at)) continue;
      (stump ? stumps : pebbles).add(id);
      const node = (stump ? this.stumps : this.pebbles)?.acquire(id);
      node?.position.set(x, 0, view.place(at));
      if (node && !stump) node.scaling.y = flat ? 0.15 : 1;
    }
    this.pebbles?.retain(pebbles);
    this.stumps?.retain(stumps);
    this.syncPaper(logic);
    if (this.goal) showAt(this.goal, view.place(R.course), NEAR, FAR);
    for (const roll of logic.rolls) this.syncOne(roll, logic, dt);
  }

  private syncPaper(logic: KloLogic): void {
    const { length, width } = R.cell;
    const live = new Map(logic.slots.map((slot) => [slot, new Set<number>()]));
    const first = Math.max(0, Math.ceil((this.view.anchor + NEAR) / length));
    const last = Math.floor((this.view.anchor + FAR) / length) - 1;
    for (let row = first; row <= last; row++) {
      for (let col = 0; col < PAPER_COLS; col++) {
        const cell = row * PAPER_COLS + col;
        const owner = logic.paper.get(cell);
        if (owner === undefined) continue;
        live.get(owner)?.add(cell);
        const node = this.paper.get(owner)?.acquire(cell);
        const z = this.view.place((row + 0.5) * length);
        node?.position.set((col + 0.5) * width - R.halfX, 0, z);
      }
    }
    for (const [slot, cells] of live) this.paper.get(slot)?.retain(cells);
  }

  private syncOne(roll: Roll, logic: KloLogic, dt: number): void {
    const node = this.rolls.get(roll.slot);
    const figure = this.figures.get(roll.slot);
    if (!node || !figure) return;
    const now = logic.clock.time;
    const radius = logic.radiusOf(roll);
    const z = Math.max(NEAR + 1, this.view.place(roll.distance));
    const wobbles = now < roll.wobbleUntil && !this.over;
    const tilt = wobbles ? Math.sin(now * 30) * 0.2 : 0;
    node.position.set(roll.x, radius + 0.04, z);
    node.scaling.set(1.1, radius * 2, radius * 2);
    node.rotation.x = (roll.distance / radius) % (Math.PI * 2);
    node.rotation.y = roll.steer * 0.25 + tilt;
    // Die Figur läuft oben auf der Rolle mit.
    figure.place(roll.x, z, roll.steer * 0.4, radius * 2 + 0.05);
    figure.root.rotation.z = tilt;
    figure.show({ stunned: wobbles, moving: roll.speed > 2 }, dt, this.over);
  }
}

export const klopapierAbhang: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KlopapierAbhang(),
};
