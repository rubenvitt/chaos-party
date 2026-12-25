/**
 * Schubkarre (MG-135) – Ansicht: Die Kamera folgt dem Feld über eine runde Wiese mit dem
 * Marktwagen in der Mitte. Die Karre neigt sich in der Kurve sichtbar, und kurz vor dem Kippen
 * blinkt ein roter Ring darunter. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  propPool,
  type KitCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BarrowBot } from './bot.ts';
import { SCHUBKARRE_INFO as INFO } from './info.ts';
import {
  BarrowLogic,
  FIELD,
  KARREN_RULES as R,
  loadValue,
  type Barrow,
  type BarrowEvent,
} from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
/** Ab dieser Neigung warnt der Ring. */
const WARN = 0.62;

const PUMPKIN: readonly PropPart[] = [
  ['ball', [0.62, 0.48, 0.62], '#ff8c1a', [0, 0.24, 0], MATT],
  ['ball', [0.36, 0.52, 0.66], '#ffa53d', [0, 0.25, 0], MATT],
  ['cyl', [0.07, 0.1, 0.16], '#3f7a2f', [0, 0.54, 0], MATT],
];
const TRAY: readonly PropPart[] = [
  ['box', [0.86, 0.12, 0.98], SLOT_COLOR, [0, 0.46, 0.2], LACK],
  ['box', [0.1, 0.32, 0.98], SLOT_COLOR, [-0.44, 0.6, 0.2], { ...LACK, rot: [0, 0, 0.25] }],
  ['box', [0.1, 0.32, 0.98], SLOT_COLOR, [0.44, 0.6, 0.2], { ...LACK, rot: [0, 0, -0.25] }],
  ['box', [0.86, 0.3, 0.1], SLOT_COLOR, [0, 0.6, 0.7], { ...LACK, rot: [0.3] }],
  ['box', [0.08, 0.08, 1.1], '#8a5a3c', [-0.3, 0.5, -0.6], MATT],
  ['box', [0.08, 0.08, 1.1], '#8a5a3c', [0.3, 0.5, -0.6], MATT],
  ['cyl', [0.44, 0.44, 0.14], '#22222a', [0, 0.22, 0.72], { ...MATT, rot: [0, 0, Math.PI / 2] }],
];
/** Plätze der Kürbisse auf der Karre: erst vier unten, dann zwei obendrauf. */
const NEST = [
  [-0.2, 0.5, 0],
  [0.2, 0.5, 0.05],
  [-0.2, 0.5, 0.42],
  [0.2, 0.5, 0.44],
  [0, 0.86, 0.1],
  [0.02, 0.86, 0.42],
] as const;
const RING: readonly PropPart[] = [
  ['ring', [1.9, 0.12], '#ff2b2b', [0, 0.06, 0], { detail: 26, emissive: 0.6 }],
];
const MARKET: readonly PropPart[] = [
  ['disc', [R.market * 2], '#ffd43b', [0, 0.05, 0], { detail: 32 }],
  ['box', [1.5, 0.5, 0.9], '#c98b4f', [0, 0.5, 0], MATT],
  ['box', [1.6, 0.08, 1], '#8a5a3c', [0, 0.78, 0], MATT],
  ...[-1, 1].map((x): PropPart => {
    return ['cyl', [0.08, 0.08, 1.9], '#8a5a3c', [x * 0.7, 1.2, 0], MATT];
  }),
  ...[-2, -1, 0, 1, 2].map((n): PropPart => {
    return ['box', [0.36, 0.08, 1.4], n % 2 ? '#ffffff' : '#e8574d', [n * 0.36, 2.15, 0], LACK];
  }),
  ['ball', [0.5, 0.4, 0.5], '#ff8c1a', [-0.4, 1, 0], MATT],
  ['ball', [0.42, 0.34, 0.42], '#ffa53d', [0.36, 0.98, 0.1], MATT],
];

class Schubkarre extends KitMinigame<BarrowLogic, BarrowEvent> {
  private camera: KitCamera | null = null;
  private readonly trays = new Map<Slot, TransformNode>();
  private readonly rings = new Map<Slot, TransformNode>();
  private readonly loads = new Map<Slot, TransformNode[]>();
  private pumpkins: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'karre', BarrowLogic, BarrowBot);
  }

  protected async build(stage: MinigameStage, _logic: BarrowLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', FIELD, { zoom: 1.45, targetY: 0.3 });
    this.camera.camera.beta = 0.86;
    await buildArena(stage, FIELD, { ort: 'garten', kulisse: true });
    buildProp(stage, 'marktwagen', MARKET, 0);
    this.pumpkins = await propPool(stage, 'kuerbis', PUMPKIN, R.pumpkins + 6);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const tray = buildProp(stage, 'schubkarre', TRAY, slot, { slotColor });
      this.trays.set(slot, tray);
      this.rings.set(slot, buildProp(stage, 'kippwarnung', RING, slot, { hidden: true }));
      const loads: TransformNode[] = [];
      for (const [n, [x, y, z]] of NEST.entries()) {
        await stage.pace();
        const at = { x, y, z, parent: tray, scale: 0.72, hidden: true };
        loads.push(buildProp(stage, 'ladung', PUMPKIN, `${slot}-${n}`, at));
      }
      this.loads.set(slot, loads);
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BarrowLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: BarrowLogic) {
    const barrow = logic.barrow(slot);
    if (!barrow) return undefined;
    if (logic.dizzy(barrow)) return 'umgekippt!';
    return barrow.load > 0 ? `Fuhre zählt ${loadValue(barrow.load)}` : undefined;
  }

  protected onEvent(event: BarrowEvent, fx: Sdk.MinigameFx, logic: BarrowLogic): void {
    const barrow = logic.barrow(event.slot);
    const at = { x: barrow?.x ?? 0, y: 0.7, z: barrow?.z ?? 0 };
    if (event.type === 'load') {
      fx.sound('pop', { volume: 0.5, pitch: 0.8 + event.load * 0.1 });
    } else if (event.type === 'tip') {
      fx.sound('fall');
      fx.burst('dust', at, '#ffa53d');
      fx.shake(0.1);
    } else {
      fx.sound('coin', { pitch: 0.8 + event.load * 0.1 });
      fx.burst(event.load > 3 ? 'confetti' : 'sparkle', { x: 0, y: 1.6, z: 0 }, '#ffd43b');
    }
  }

  protected sync(dt: number, logic: BarrowLogic): void {
    this.pumpkins?.recycle();
    for (const { id, x, z } of logic.pumpkins) {
      const node = this.pumpkins?.acquire(id);
      node?.position.set(x, 0, z);
      if (node) node.rotation.y = id * 0.9;
    }
    this.pumpkins?.sweep();
    for (const barrow of logic.barrows) this.syncBarrow(barrow, logic, dt);
    this.camera?.follow(logic.barrows, dt);
  }

  private syncBarrow(barrow: Barrow, logic: BarrowLogic, dt: number): void {
    const { heading, lean, load, slot, x, z } = barrow;
    const dizzy = logic.dizzy(barrow);
    const tray = this.trays.get(slot);
    tray?.position.set(x, 0, z);
    // Umgekippt liegt die Karre auf der Seite.
    tray?.rotation.set(0, heading, dizzy && !this.over ? 1.3 : -lean * 0.6);
    for (const [n, node] of (this.loads.get(slot) ?? []).entries()) node.setEnabled(n < load);
    const ring = this.rings.get(slot);
    const warns = Math.abs(lean) > WARN && load > 0 && !this.over;
    ring?.setEnabled(warns && Math.sin(logic.clock.time * 30) > -0.4);
    ring?.position.set(x, 0, z);
    const back = 1.05;
    const moving = !dizzy && Math.hypot(barrow.stick.x, barrow.stick.y) > 0.15;
    const figure = this.figures.get(slot);
    figure?.place(x - Math.sin(heading) * back, z - Math.cos(heading) * back, heading);
    figure?.show({ stunned: dizzy, moving }, dt, this.over);
  }
}

export const schubkarre: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Schubkarre(),
};
