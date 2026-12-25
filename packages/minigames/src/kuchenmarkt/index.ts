/**
 * Kuchenmarkt (MG-116) – Ansicht: Marktstände nebeneinander im Garten, davor eine Schlange aus
 * Gästen. Über dem Dach schweben so viele Münzen, wie ein Kuchen kostet. Beim Verkauf laufen die Gäste
 * einer nach dem anderen los, zuerst zum billigsten Stand.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  propPool,
  SLOT_COLOR,
  VoteMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { MarktBot } from './bot.ts';
import { KUCHENMARKT_INFO as INFO } from './info.ts';
import { MARKT_RULES, MarktLogic, type MarktEvent } from './logic.ts';

const MARKET = arenaLayout({ form: 'eckig', halfX: 7.6, halfZ: 3.8 });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const STALL_Z = 1.4;
/** So lange braucht ein Gast bis zum Stand, und so kurz danach geht der nächste los (s). */
const WALK_S = 0.7;
const EVERY_S = 0.15;

const STALL: readonly PropPart[] = [
  ['box', [2.5, 0.9, 0.8], '#c98b4f', [0, 0.45, 0], MATT],
  ['box', [2.6, 0.1, 0.9], '#f3ead2', [0, 0.95, 0], MATT],
  ['cyl', [0.12, 0.12, 3.7], '#8a5a3c', [-1.2, 1.85, 0.3], MATT],
  ['cyl', [0.12, 0.12, 3.7], '#8a5a3c', [1.2, 1.85, 0.3], MATT],
  ['box', [2.8, 0.12, 1.4], SLOT_COLOR, [0, 3.75, 0.3], { ...LACK, rot: [-0.3] }],
  ['box', [2.1, 0.7, 0.08], '#6b4428', [0, 0.45, -0.45], MATT],
];
const CAKE: readonly PropPart[] = [
  ['cyl', [0.52, 0.52, 0.26], '#ff9fc4', [0, 0.13, 0], LACK],
  ['cyl', [0.54, 0.54, 0.08], '#ffffff', [0, 0.28, 0], LACK],
  ['ball', [0.16], '#e0233d', [0, 0.38, 0], LACK],
];
const COIN: readonly PropPart[] = [
  ['cyl', [0.38, 0.38, 0.08], '#f2c94c', [0, 0, 0], { ...LACK, emissive: 0.3, rot: [Math.PI / 2] }],
];
const GUEST: readonly PropPart[] = [
  ['cyl', [0.24, 0.62, 0.8], '#7048e8', [0, 0.4, 0], MATT],
  ['ball', [0.46], '#7048e8', [0, 0.95, 0], MATT],
];

class Kuchenmarkt extends VoteMinigame<'preis' | 'verkauf', MarktEvent, MarktLogic> {
  private guests: NodePool<TransformNode> | null = null;
  private cakes: NodePool<TransformNode> | null = null;
  private coins: NodePool<TransformNode> | null = null;
  private served = 0;

  constructor() {
    super(INFO, 'markt', MarktLogic, MarktBot);
  }

  protected async build(stage: MinigameStage, _logic: MarktLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', MARKET, { zoom: 0.7, targetY: 2.4 });
    await buildArena(stage, MARKET, { ort: 'garten', kulisse: true });
    const count = ctx.players.length;
    await this.seat(
      stage,
      ctx,
      (index) => ({ x: (index - (count - 1) / 2) * 3.4 + 0.5, y: 0.75, z: STALL_Z + 0.95 }),
      { badgeHeight: 1.75 },
    );
    for (const { slot, color: slotColor } of ctx.players) {
      await stage.pace();
      const x = this.homes.get(slot)?.x ?? 0;
      buildProp(stage, 'marktstand', STALL, slot, { x, z: STALL_Z, slotColor });
    }
    const most = count * MARKT_RULES.stock;
    this.guests = await mergedPool(stage, 'gast', GUEST, most);
    this.cakes = await propPool(stage, 'kuchen', CAKE, most);
    this.coins = await mergedPool(stage, 'muenze', COIN, count * MARKT_RULES.coins.frech);
    this.buildTimer(stage, 5, { y: 0.2, z: -5.3 });
  }

  protected override banner(logic: MarktLogic) {
    if (logic.phase !== 'preis') return undefined;
    return `${String(logic.customers)} Gäste, ${String(logic.slots.length * MARKT_RULES.stock)} Kuchen${logic.finale ? ', doppelt!' : ''}`;
  }

  protected show(event: MarktEvent | { type: 'phase' }, fx: Sdk.MinigameFx, logic: MarktLogic) {
    if (event.type === 'crowd') {
      this.served = 0;
      fx.sound('go', { volume: 0.4 });
    } else if (event.type === 'sale') {
      fx.sound('whoosh', { volume: 0.5 });
      for (const slot of event.soldOut) {
        const x = this.homes.get(slot)?.x ?? 0;
        fx.burst('confetti', { x, y: 2.4, z: STALL_Z });
      }
    } else if (logic.phase === 'verkauf') fx.sound('tick');
  }

  protected sync(dt: number, logic: MarktLogic): void {
    const selling = logic.phase === 'verkauf';
    const walk = (n: number) =>
      selling ? Math.max(0, Math.min(1, (logic.since - n * EVERY_S) / WALK_S)) : 0;
    this.guests?.recycle();
    this.cakes?.recycle();
    this.coins?.recycle();
    const sold = new Map(logic.slots.map((slot) => [slot, 0]));
    for (let n = 0; n < logic.customers; n++) {
      const seller = logic.queue[n];
      const t = seller === undefined ? 0 : walk(n);
      const from = { x: (n - (logic.customers - 1) / 2) * 0.95, z: -2.6 - (n % 2) * 0.5 };
      const place = seller === undefined ? 0 : (sold.get(seller) ?? 0);
      const to = { x: (this.homes.get(seller ?? 1)?.x ?? 0) - 0.7 + place * 0.7, z: STALL_Z - 1.2 };
      if (seller !== undefined && t >= 1) sold.set(seller, place + 1);
      const hop = t > 0 && t < 1 ? Math.abs(Math.sin(t * 9)) * 0.25 : 0;
      this.guests
        ?.acquire(n)
        .position.set(from.x + (to.x - from.x) * t, hop, from.z + (to.z - from.z) * t);
    }
    const served = [...sold.values()].reduce((sum, n) => sum + n, 0);
    if (served > this.served)
      this.ctx?.fx.sound('coin', { volume: 0.35, pitch: 0.9 + served * 0.04 });
    this.served = served;
    for (const slot of logic.slots) {
      const x = this.homes.get(slot)?.x ?? 0;
      for (let n = sold.get(slot) ?? 0; n < MARKT_RULES.stock; n++) {
        this.cakes?.acquire(slot * 10 + n).position.set(x - 0.7 + n * 0.7, 1, STALL_Z);
      }
      const tag = logic.tags.get(slot) ?? null;
      const price = selling && tag ? MARKT_RULES.coins[tag] : 0;
      for (let n = 0; n < price; n++) {
        this.coins
          ?.acquire(slot * 10 + n)
          .position.set(x + (n - (price - 1) / 2) * 0.4, 4.35, STALL_Z);
      }
      this.stand(slot, logic, dt);
    }
    this.guests?.sweep();
    this.cakes?.sweep();
    this.coins?.sweep();
    this.syncTimer(logic);
  }
}

export const kuchenmarkt: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kuchenmarkt(),
};
