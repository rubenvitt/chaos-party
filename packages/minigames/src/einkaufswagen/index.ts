/**
 * Einkaufswagen (MG-132) – Ansicht: Die Kamera folgt dem Feld durch einen kleinen Laden. Die Ware
 * liegt sichtbar im Wagen, und wer aufgesprungen ist, steht hinten auf. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  propPool,
  type KitCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { CartBot } from './bot.ts';
import { EINKAUFSWAGEN_INFO as INFO } from './info.ts';
import { CART_RULES as R, CartLogic, HALL, SHELVES, TILLS, type CartEvent } from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const METAL = { finish: 'metall', detail: 12 } as const;
const GOODS = ['#ff6b6b', '#4dabf7', '#58d66a', '#ffa94d', '#da77f2'] as const;

const CART: readonly PropPart[] = [
  ['box', [0.86, 0.08, 1.1], '#aab4c0', [0, 0.36, 0.1], METAL],
  ['box', [0.06, 0.42, 1.1], '#c9ced6', [-0.42, 0.6, 0.1], { ...METAL, alpha: 0.65 }],
  ['box', [0.06, 0.42, 1.1], '#c9ced6', [0.42, 0.6, 0.1], { ...METAL, alpha: 0.65 }],
  ['box', [0.86, 0.42, 0.06], SLOT_COLOR, [0, 0.6, 0.66], LACK],
  ['box', [1, 0.12, 0.12], SLOT_COLOR, [0, 0.98, -0.52], LACK],
  ['box', [0.7, 0.06, 0.3], '#3b3b44', [0, 0.18, -0.6], MATT],
  ...[-1, 1].flatMap((x): PropPart[] =>
    [-0.35, 0.55].map((z): PropPart => {
      return ['ball', [0.12, 0.24, 0.24], '#22222a', [x * 0.38, 0.12, z], MATT];
    }),
  ),
];
/** Vier Plätze im Korb, in der Reihenfolge des Einladens. */
const NEST = [
  [-0.2, 0.52, -0.12],
  [0.2, 0.52, -0.12],
  [-0.2, 0.52, 0.34],
  [0.2, 0.52, 0.34],
] as const;
const WARE: readonly PropPart[] = [
  ['box', [0.46, 0.4, 0.34], '#ff8c42', [0, 0.24, 0], LACK],
  ['box', [0.47, 0.14, 0.35], '#ffffff', [0, 0.26, 0], MATT],
];
const GOLD: readonly PropPart[] = [
  ['cyl', [0.42, 0.5, 0.5], '#ffd43b', [0, 0.28, 0], { ...LACK, emissive: 0.35 }],
  ['cyl', [0.5, 0.5, 0.1], '#c97b16', [0, 0.56, 0], LACK],
];
const TILL: readonly PropPart[] = [
  ['box', [2, 0.04, 2.2], '#ffd43b', [0, 0.04, 0], MATT],
  ['box', [0.7, 0.8, 2.1], '#e8574d', [0.95, 0.4, 0], LACK],
  ['box', [0.5, 0.08, 1.9], '#3b3b44', [0.95, 0.84, 0], MATT],
  ['box', [0.4, 0.4, 0.4], '#fff3d6', [0.95, 1.06, 0.6], LACK],
  ['cyl', [0.08, 0.08, 1.5], '#c9ced6', [0.95, 1.5, -0.8], METAL],
  ['ball', [0.36], '#58d66a', [0.95, 2.3, -0.8], { ...LACK, emissive: 0.7 }],
];
/** Alle Regale auf einmal, je Farbe eine Liste: So wird jede Farbe ein einziges Mesh. */
function shelfParts(): readonly (readonly PropPart[])[] {
  const colors = new Map<string, PropPart[]>();
  const add = (size: number[], color: string, at: [number, number, number]) => {
    colors.set(color, [...(colors.get(color) ?? []), ['box', size, color, at, MATT]]);
  };
  for (const [turn, { halfX, halfZ, x, z }] of SHELVES.entries()) {
    const [width, depth] = [halfX * 2, halfZ * 2];
    add([width, 0.14, depth], '#8a5a3c', [x, 0.1, z]);
    add([width, 0.1, depth], '#8a5a3c', [x, 0.62, z]);
    add([width, 1.05, 0.08], '#c98b4f', [x, 0.56, z]);
    for (let n = 0; n < 4; n++) {
      const at = x + ((n - 1.5) * width) / 4.4;
      const color = (step: number) => GOODS[(n + step + turn) % GOODS.length] ?? '#ff6b6b';
      add([width / 6, 0.36, depth * 0.8], color(0), [at, 0.36, z]);
      add([width / 7, 0.32, depth * 0.7], color(2), [at + 0.05, 0.84, z]);
    }
  }
  return [...colors.values()];
}

class Einkaufswagen extends KitMinigame<CartLogic, CartEvent> {
  private camera: KitCamera | null = null;
  private readonly carts = new Map<Slot, TransformNode>();
  private ware: NodePool<TransformNode> | null = null;
  private gold: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'einkauf', CartLogic, CartBot);
  }

  protected async build(stage: MinigameStage, _logic: CartLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', HALL, { zoom: 1.25, targetY: 0.3 });
    this.camera.camera.beta = 0.82;
    await buildArena(stage, HALL, { ort: 'kueche', kulisse: true });
    for (const parts of shelfParts()) (await mergedPool(stage, 'regal', parts, 1)).acquire(0);
    for (const [n, { x, z }] of TILLS.entries()) {
      buildProp(stage, 'kasse', TILL, n, { x, z, turn: x < 0 ? Math.PI : 0 });
    }
    const loads = ctx.players.length * R.capacity;
    this.ware = await propPool(stage, 'ware', WARE, R.ware + Math.ceil(loads / 2));
    this.gold = await propPool(stage, 'goldglas', GOLD, 5);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.carts.set(slot, buildProp(stage, 'einkaufswagen', CART, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: CartLogic): CartEvent | null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: CartLogic) {
    const cart = logic.cart(slot);
    if (!cart) return undefined;
    if (cart.load.length === R.capacity) return 'voll, zur Kasse';
    const worth = cart.load.reduce((sum, value) => sum + value, 0);
    return worth > 0 ? `${worth} im Wagen` : undefined;
  }

  protected onEvent(event: CartEvent, fx: Sdk.MinigameFx, logic: CartLogic): void {
    const cart = logic.cart(event.slot);
    const at = { x: cart?.x ?? 0, y: 0.6, z: cart?.z ?? 0 };
    switch (event.type) {
      case 'ride':
        fx.sound('whoosh', { volume: 0.5 });
        fx.burst('dust', { ...at, y: 0.1 });
        return;
      case 'off':
        fx.sound('tick', { volume: 0.4 });
        return;
      case 'crash':
        fx.sound('hit');
        fx.burst('impact', at);
        fx.shake(0.18);
        return;
      case 'load':
        fx.sound('pop', { volume: 0.5, pitch: event.ware.worth > 1 ? 1.4 : 1 });
        if (event.ware.worth > 1) fx.burst('sparkle', at, '#ffd43b');
        return;
      case 'pay':
        fx.sound('coin', { pitch: 0.9 + event.points * 0.04 });
        fx.burst('sparkle', { ...at, y: 1.2 }, '#58d66a');
        return;
      case 'done':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: CartLogic): void {
    const now = logic.clock.time;
    this.ware?.recycle();
    this.gold?.recycle();
    for (const { id, worth, x, z } of logic.ware) {
      const node = (worth > 1 ? this.gold : this.ware)?.acquire(id);
      node?.position.set(x, 0.05, z);
      node?.scaling.setAll(1.15);
      if (node) node.rotation.y = worth > 1 ? now * 1.5 : id * 1.1;
    }
    for (const cart of logic.carts) {
      const { heading, load, riding, slot, x, z } = cart;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      const node = this.carts.get(slot);
      node?.position.set(x, 0, z);
      if (node) node.rotation.y = heading;
      for (const [n, worth] of load.entries()) {
        const [side = 0, y = 0, ahead = 0] = NEST[n] ?? [];
        // Eigene Schlüssel je Wagenplatz, damit sie nicht mit der Ware am Boden zusammenfallen.
        const item = (worth > 1 ? this.gold : this.ware)?.acquire(-(slot * 10 + n));
        item?.position.set(x + cos * side + sin * ahead, y - 0.12, z - sin * side + cos * ahead);
        item?.scaling.setAll(0.8);
        if (item) item.rotation.y = heading;
      }
      const dizzy = logic.dizzy(cart);
      const back = riding ? 0.68 : 0.95;
      const figure = this.figures.get(slot);
      figure?.place(x - sin * back, z - cos * back, heading, riding ? 0.22 : 0);
      const moving = !riding && Math.hypot(cart.stick.x, cart.stick.y) > 0.15;
      figure?.show({ stunned: dizzy, moving, dashing: riding }, dt, this.over);
    }
    this.ware?.sweep();
    this.gold?.sweep();
    this.camera?.follow(logic.carts, dt);
  }
}

export const einkaufswagen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Einkaufswagen(),
};
