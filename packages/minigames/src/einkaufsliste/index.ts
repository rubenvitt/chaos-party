/**
 * Einkaufsliste (MG-093) – Ansicht: kleiner Laden von oben, acht Kisten an den Rändern, die Kasse in
 * der Mitte. Der eigene Zettel liegt kurz über der Figur, danach muss der Kopf reichen. Im Korb
 * sieht man jederzeit, was drin ist.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving, type Point } from '@chaos-party/minigame-kit';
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
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LadenBot } from './bot.ts';
import { EINKAUFSLISTE_INFO as INFO } from './info.ts';
import {
  CRATES,
  LADEN_RULES as R,
  LadenLogic,
  TILL,
  type LadenEvent,
  type Shopper,
} from './logic.ts';

const SHOP = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.6, halfZ: R.halfZ + 1.4 });
const LACK = { finish: 'lack', detail: 14 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const UP = Math.PI / 2;

const CRATE: readonly PropPart[] = [
  ['box', [2.5, 0.5, 1.2], '#a8703c', [0, 0.3, 0], MATT],
  ['box', [2.2, 0.06, 0.95], '#5c3a1e', [0, 0.55, 0], MATT],
];
const COUNTER: readonly PropPart[] = [
  ['cyl', [2.9, 2.9, 0.08], '#ffd43b', [0, 0.05, 0], { ...LACK, detail: 32 }],
  ['box', [1.7, 0.8, 0.9], '#e0233d', [0, 0.42, 0], LACK],
  ['box', [0.75, 0.5, 0.6], '#f4f4f4', [0.3, 1.05, 0], LACK],
  ['box', [0.55, 0.1, 0.3], '#37b24d', [0.3, 1.33, 0], { ...LACK, emissive: 0.6 }],
];
const BASKET: readonly PropPart[] = [
  ['box', [1.05, 0.34, 0.8], SLOT_COLOR, [0, 0, 0], LACK],
  ['box', [0.9, 0.06, 0.66], '#fff3d6', [0, 0.16, 0], MATT],
];
const NOTE_Y = 2.6;
/** Zettel, liegt flach über der Figur. */
const NOTE: readonly PropPart[] = [
  ['box', [2.5, 0.06, 1.7], SLOT_COLOR, [0, -0.05, 0], LACK],
  ['box', [2.3, 0.08, 1.5], '#ffffff', [0, 0, 0], { ...MATT, emissive: 0.25 }],
];
/** Acht Waren mit eigener Farbe und eigenem Umriss von oben, etwa 1 m groß. */
const GOODS: readonly (readonly PropPart[])[] = [
  // Apfel
  [
    ['ball', [0.85], '#e0233d', [0, 0.4, 0], LACK],
    ['ball', [0.4, 0.1, 0.2], '#37b24d', [0.18, 0.84, 0.14], MATT],
  ],
  // Banane
  [
    ['ball', [0.95, 0.32, 0.36], '#ffd43b', [0, 0.2, 0.12], LACK],
    ['ball', [0.5, 0.28, 0.32], '#ffd43b', [-0.36, 0.2, -0.12], { ...LACK, rot: [0, -0.8] }],
    ['ball', [0.5, 0.28, 0.32], '#ffd43b', [0.36, 0.2, -0.12], { ...LACK, rot: [0, 0.8] }],
  ],
  // Milch
  [
    ['box', [0.66, 0.8, 0.66], '#4dabf7', [0, 0.4, 0], LACK],
    ['box', [0.66, 0.2, 0.2], '#ffffff', [0, 0.86, 0], LACK],
  ],
  // Käse
  [['cyl', [1.15, 1.15, 0.45], '#ffa94d', [0, 0.24, 0], { ...MATT, detail: 3 }]],
  // Brot
  [
    ['ball', [1.1, 0.55, 0.6], '#a8602c', [0, 0.28, 0], MATT],
    ['box', [0.08, 0.06, 0.4], '#f1cf9c', [-0.2, 0.54, 0], MATT],
    ['box', [0.08, 0.06, 0.4], '#f1cf9c', [0.12, 0.55, 0], MATT],
  ],
  // Möhre
  [
    ['cyl', [0.06, 0.42, 1], '#ff7a00', [0.1, 0.22, 0], { ...LACK, rot: [0, 0, -UP] }],
    ['ball', [0.4, 0.24, 0.5], '#37b24d', [-0.5, 0.22, 0], MATT],
  ],
  // Eier
  [
    ['ball', [0.46, 0.5, 0.46], '#d9a066', [-0.24, 0.26, -0.16], LACK],
    ['ball', [0.46, 0.5, 0.46], '#d9a066', [0.24, 0.26, -0.16], LACK],
    ['ball', [0.46, 0.5, 0.46], '#d9a066', [0, 0.26, 0.26], LACK],
  ],
  // Fisch
  [
    ['ball', [0.95, 0.3, 0.5], '#20c997', [0.08, 0.2, 0], LACK],
    ['cyl', [0.6, 0.6, 0.12], '#0b7285', [-0.5, 0.2, 0], { ...LACK, detail: 3 }],
  ],
];

interface Kit {
  readonly basket: TransformNode;
  readonly note: TransformNode;
}

class Einkaufsliste extends KitMinigame<LadenLogic, LadenEvent> {
  private readonly goods: NodePool<TransformNode>[] = [];
  private readonly kits = new Map<Slot, Kit>();

  constructor() {
    super(INFO, 'laden', LadenLogic, LadenBot);
  }

  protected async build(stage: MinigameStage, _logic: LadenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', SHOP, { zoom: 0.74 });
    await buildArena(stage, SHOP, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'kasse', COUNTER, 0, TILL);
    for (const [kind, parts] of GOODS.entries()) {
      await stage.pace();
      const { x, z } = CRATES[kind] ?? TILL;
      buildProp(stage, 'regal', CRATE, kind, { x, z });
      for (const side of [-1, 0, 1]) {
        const at = { x: x + side * 0.72, y: 0.55, z: z + (side === 0 ? 0.12 : -0.08) };
        buildProp(stage, 'ware', parts, `${kind}-${side}`, { ...at, scale: 0.78 });
      }
      this.goods.push(await propPool(stage, 'einkauf', parts, ctx.players.length * 2));
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.kits.set(slot, {
        basket: buildProp(stage, 'einkaufskorb', BASKET, slot, { slotColor }),
        note: buildProp(stage, 'zettel', NOTE, slot, { slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: LadenLogic): LadenEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.grab(slot) : logic.smuggle(slot);
  }

  protected override status(slot: Slot, logic: LadenLogic) {
    const who = logic.shopper(slot);
    if (!who) return undefined;
    // Wie viele es waren, darf man wissen; welche, nicht.
    return logic.reading(who) ? 'merken!' : `Korb ${who.basket.length} von ${who.list.length}`;
  }

  protected onEvent(event: LadenEvent, fx: Sdk.MinigameFx): void {
    const { who } = event;
    const at = { x: who.x, y: 1.2, z: who.z };
    const color = this.figures.get(who.slot)?.player.color;
    switch (event.type) {
      case 'take': {
        fx.sound('pop', { volume: 0.4, pitch: 0.9 + who.basket.length * 0.05 });
        return;
      }
      case 'miss': {
        fx.sound('tick', { volume: 0.25 });
        return;
      }
      case 'drop': {
        fx.sound('bump', { volume: 0.3 });
        return;
      }
      case 'smuggle': {
        const { x, z } = event.victim;
        fx.sound('whoosh', { volume: 0.5, pitch: 1.3 });
        fx.burst('impact', { x, y: 1.2, z }, color);
        return;
      }
      case 'pay':
        fx.sound(event.gain > 0 ? 'coin' : 'buzz', { volume: 0.6 });
        {
          fx.burst(
            event.bill.complete ? 'confetti' : event.gain > 0 ? 'sparkle' : 'smoke',
            at,
            color,
          );
          return;
        }
    }
  }

  protected sync(dt: number, logic: LadenLogic): void {
    for (const pool of this.goods) pool.releaseAll();
    const notes: { x: number; z: number }[] = [];
    for (const who of logic.shoppers) {
      // Der Zettel bleibt im Bild und legt sich neben die schon liegenden, nie darauf.
      const note = { x: Math.max(-6.1, Math.min(6.1, who.x)), z: Math.min(2.4, who.z + 1.5) };
      const side = note.x > 0 ? -1 : 1;
      while (notes.some(({ x, z }) => Math.abs(x - note.x) < 2.6 && Math.abs(z - note.z) < 1.8)) {
        note.x += side * 0.4;
      }
      if (logic.reading(who)) notes.push(note);
      this.syncShopper(who, note, logic, dt);
    }
  }

  private syncShopper(who: Shopper, note: Point, logic: LadenLogic, dt: number): void {
    const { slot, x, z, heading } = who;
    const kit = this.kits.get(slot);
    const [dx, dz] = [Math.sin(heading), Math.cos(heading)];
    const front = { x: x + dx * 0.75, z: z + dz * 0.75 };
    kit?.basket.position.set(front.x, 0.75, front.z);
    if (kit) kit.basket.rotation.y = heading;
    const put = (
      kind: number,
      key: number,
      at: { x: number; y: number; z: number },
      size: number,
    ) => {
      const node = this.goods[kind]?.acquire(slot * 100 + key);
      node?.position.set(at.x, at.y, at.z);
      node?.scaling.setAll(size);
    };
    for (const [n, kind] of who.basket.entries()) {
      const [side, layer] = [((n % 3) - 1) * 0.32, Math.floor(n / 3)];
      const spot = { x: front.x + dz * side, y: 0.92 + layer * 0.28, z: front.z - dx * side };
      put(kind, n, spot, 0.42);
    }
    const reading = logic.reading(who) && !this.over;
    kit?.note.setEnabled(reading);
    kit?.note.position.set(note.x, NOTE_Y, note.z);
    if (reading) {
      const rows = who.list.length > 3 ? 2 : 1;
      const wide = Math.ceil(who.list.length / rows);
      for (const [n, kind] of who.list.entries()) {
        const [column, row] = [n % wide, Math.floor(n / wide)];
        const spot = {
          x: note.x + (column - (wide - 1) / 2) * 0.76,
          y: NOTE_Y + 0.05,
          z: note.z + (rows === 1 ? 0 : 0.36 - row * 0.72),
        };
        put(kind, 20 + n, spot, 0.62);
      }
    }
    const figure = this.figures.get(slot);
    figure?.place(x, z, heading);
    figure?.show({ stunned: false, moving: isMoving(who) }, dt, this.over);
  }
}

export const einkaufsliste: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Einkaufsliste(),
};
