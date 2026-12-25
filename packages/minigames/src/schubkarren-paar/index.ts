/**
 * Schubkarren-Paar (MG-172) – Ansicht: Wiese mit zwei Ställen, die Kamera folgt beiden Karren. Pfeile
 * am Boden zeigen, wer gerade links und rechts und wer vor und zurück steuert.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  compactPool,
  createCamera,
  type KitCamera,
  type MinigameStage,
  type NodePool,
  PairMinigame,
  type PropPart,
  sideColor,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BarrowBot } from './bot.ts';
import { SCHUBKARREN_PAAR_INFO as INFO } from './info.ts';
import { BARROW_RULES as R, BarrowLogic, type BarrowEvent, type Cart } from './logic.ts';

/** Etwas größer als das Spielfeld: Wer schiebt, läuft hinter der Karre. */
const YARD = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.6, halfZ: R.halfZ + 1 });
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

/** Karre, vorn ist +z. */
const cart = (color: string): readonly PropPart[] => [
  ['box', [1.05, 0.12, 1.25], color, [0, 0.42, 0], LACK],
  ['box', [0.1, 0.36, 1.25], color, [-0.55, 0.6, 0], { ...LACK, rot: [0, 0, 0.25] }],
  ['box', [0.1, 0.36, 1.25], color, [0.55, 0.6, 0], { ...LACK, rot: [0, 0, -0.25] }],
  ['box', [1.05, 0.36, 0.1], color, [0, 0.6, 0.62], { ...LACK, rot: [0.3] }],
  ['cyl', [0.56, 0.56, 0.18], '#2b3142', [0, 0.28, 0.85], { ...LACK, rot: [0, 0, Math.PI / 2] }],
  ['box', [0.09, 0.09, 1.1], '#a8784a', [-0.45, 0.62, -1.05], { ...MATT, rot: [-0.18] }],
  ['box', [0.09, 0.09, 1.1], '#a8784a', [0.45, 0.62, -1.05], { ...MATT, rot: [-0.18] }],
];
const BALE: readonly PropPart[] = [
  ['cyl', [0.62, 0.62, 0.6], '#f0cf63', [0, 0.31, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  ['cyl', [0.64, 0.64, 0.08], '#d6453d', [0, 0.31, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
];
const STUMP: readonly PropPart[] = [
  ['cyl', [1, 1.15, 0.55], '#8a5a3c', [0, 0.27, 0], MATT],
  ['cyl', [0.86, 0.86, 0.06], '#e2bd86', [0, 0.56, 0], MATT],
];
/** Stall, offen zur Mitte (+x). */
const stable = (color: string): readonly PropPart[] => [
  ['box', [2.1, 0.05, 2.5], '#f0dc9c', [0.3, 0.03, 0], MATT],
  ['box', [0.14, 0.6, 2.6], '#b5452f', [-0.75, 0.3, 0], MATT],
  ['box', [0.2, 0.14, 2.74], color, [-0.75, 0.66, 0], LACK],
  ['box', [1, 0.45, 0.14], '#b5452f', [-0.3, 0.22, 1.3], MATT],
  ['box', [1, 0.45, 0.14], '#b5452f', [-0.3, 0.22, -1.3], MATT],
  ['cyl', [0.16, 0.16, 1.7], '#b5452f', [-0.75, 0.85, 1.3], MATT],
  ['box', [0.7, 0.4, 0.06], color, [-0.4, 1.5, 1.3], LACK],
];
/** Doppelpfeil am Boden entlang x. */
const ARROW: readonly PropPart[] = [
  ['box', [0.9, 0.04, 0.16], '#ffffff', [0, 0, 0], { emissive: 0.6 }],
  ...[-1, 1].map((dir): PropPart => {
    const look = { emissive: 0.6, detail: 3, rot: [0, 0, (-dir * Math.PI) / 2] };
    return ['cyl', [0, 0.46, 0.34], '#ffffff', [dir * 0.58, 0, 0], look];
  }),
];
/** Ballen auf der Karre. */
const LOAD = [
  [-0.24, 0.5, 0.3],
  [0.24, 0.5, -0.25],
  [-0.24, 0.98, -0.2],
  [0.24, 0.98, 0.25],
] as const;

class SchubkarrenPaar extends PairMinigame<BarrowLogic, BarrowEvent> {
  private camera: KitCamera | null = null;
  private readonly carts: TransformNode[] = [];
  private readonly arrows = new Map<Slot, TransformNode>();
  private bales: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'karrenpaar', BarrowLogic, BarrowBot);
  }

  protected async build(stage: MinigameStage, logic: BarrowLogic) {
    this.camera = createCamera(stage, 'verfolger', YARD, { zoom: 1.2, targetY: 0.2 });
    await buildArena(stage, YARD, { ort: 'garten', kulisse: true });
    for (const [index, at] of R.stumps.entries())
      buildProp(stage, 'baumstumpf', STUMP, index, { ...at, compact: true });
    for (const side of [0, 1] as const) {
      const at = R.stables[side];
      const turn = side === 0 ? 0 : Math.PI;
      const color = sideColor(side);
      await stage.pace();
      buildProp(stage, 'stall', stable(color), side, { ...at, turn, compact: true });
      buildEmblem(stage, side, { x: at.x + (side === 0 ? 0.4 : -0.4), y: 0.08, z: 0, scale: 0.8 });
      this.carts.push(buildProp(stage, 'karre', cart(color), side, { compact: true }));
    }
    this.bales = await compactPool(stage, 'heuballen', BALE, R.bales + 8);
    for (const slot of logic.slots) this.arrows.set(slot, buildProp(stage, 'achse', ARROW, slot));
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: BarrowLogic) {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: BarrowLogic) {
    const { x, z } = logic.steering(logic.sideOf(slot));
    if (x === z) return 'steuert allein';
    return x === slot ? 'links und rechts' : 'vor und zurück';
  }

  protected onEvent(event: BarrowEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'bump') {
      fx.sound('bump');
      fx.burst('impact', { ...event.at, y: 0.6 });
      fx.shake(0.12);
      return;
    }
    const { x, z } = event.cart;
    if (event.type === 'load') fx.sound('coin', { pitch: 0.8 + event.cart.load * 0.12 });
    if (event.type === 'drop') {
      fx.sound('fall', { volume: 0.6 });
      fx.burst('dust', { x, y: 0.6, z }, '#f0cf63');
    }
    if (event.type === 'home') {
      fx.sound('score');
      fx.burst('confetti', { x, y: 1.2, z }, sideColor(event.cart.side));
    }
  }

  protected sync(dt: number, logic: BarrowLogic): void {
    this.camera?.follow(logic.carts, dt);
    this.bales?.recycle();
    for (const { id, x, z } of logic.bales) this.bales?.acquire(id).position.set(x, 0, z);
    for (const who of logic.carts) this.syncCart(who, dt, logic);
    this.bales?.sweep();
  }

  private syncCart(who: Cart, dt: number, logic: BarrowLogic): void {
    const { heading, side, x, z } = who;
    const node = this.carts[side];
    node?.position.set(x, 0, z);
    if (node) node.rotation.y = heading;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const local = (ax: number, az: number) => ({
      x: x + ax * cos + az * sin,
      z: z - ax * sin + az * cos,
    });
    for (let n = 0; n < who.load; n++) {
      const [ax, y, az] = LOAD[n] ?? LOAD[0];
      const at = local(ax, az);
      const bale = this.bales?.acquire(-1 - n - side * 10);
      bale?.position.set(at.x, y - 0.05, at.z);
    }
    const moving = Math.hypot(who.vx, who.vz) > 0.4;
    const hands = logic.steering(side);
    const crew = logic.crews[side];
    for (const [index, slot] of crew.entries()) {
      const at = local(crew.length > 1 ? index * 0.96 - 0.48 : 0, -1.65);
      this.pose(slot, { ...at, heading }, { stunned: false, moving }, dt);
      const arrow = this.arrows.get(slot);
      const [byX, byZ] = [hands.x === slot, hands.z === slot];
      // Allein braucht es keinen Pfeil: Der Stick steuert alles.
      arrow?.setEnabled(byX !== byZ && !this.over);
      arrow?.position.set(at.x, 3.05, at.z);
      if (arrow) arrow.rotation.y = byX ? 0 : Math.PI / 2;
    }
  }
}

export const schubkarrenPaar: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SchubkarrenPaar(),
};
