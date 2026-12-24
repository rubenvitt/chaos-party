/**
 * Hüpfburg-Hoppla (MG-024) – Ansicht: eine runde Hüpfburg mit Türmen. Schatten auf dem Boden
 * zeigen, wo jemand landet, eine Druckwelle, wen der Plumps erwischt. Über der Burg hängen Sterne;
 * ihr Lichtfleck am Boden zeigt, wo man hochgeworfen werden will.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, fallHeight, isOut, polar } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  propPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BurgBot } from './bot.ts';
import { HUEPFBURG_HOPPLA_INFO as INFO } from './info.ts';
import { BURG_RULES as R, BurgLogic, type BurgEvent, type Hopper } from './logic.ts';

const FLOOR = 0.8;
const ARENA = arenaLayout({ form: 'insel', radius: R.radius, height: FLOOR });
const GUMMI = { finish: 'lack', detail: 20 } as const;
const GOLD = '#ffd43b';
const COLORS = ['#ff5d73', '#4dabf7', '#ffc21f', '#51cf66'] as const;
const color = (n: number) => COLORS[n % COLORS.length] ?? GOLD;

/** Bunte Luftkammern als Boden, Türme mit Spitzdach hinten herum. */
const CASTLE: readonly PropPart[] = [
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    const angle = (n / 8) * Math.PI * 2;
    const { x, z } = polar(angle, 2.7);
    return [
      'box',
      [4.2, 0.05, 0.9],
      color(n),
      [x, FLOOR + 0.05, z],
      { ...GUMMI, rot: [0, -angle] },
    ];
  }),
  ['cyl', [2, 2, 0.06], '#ffffff', [0, FLOOR + 0.06, 0], GUMMI],
  ...[0.15, 0.38, 0.62, 0.85].flatMap((part, n): PropPart[] => {
    const { x, z } = polar(part * Math.PI, R.radius + 0.9);
    return [
      ['cyl', [1.1, 1.3, 2.8], color(n), [x, 1.4, z], GUMMI],
      ['cyl', [0, 1.5, 1], color(n + 1), [x, 3.3, z], GUMMI],
    ];
  }),
];
/** Fünfzack: fünf Spitzen um eine Mitte, Fläche zur Kamera. */
const STAR: readonly PropPart[] = [
  ['ball', [0.5, 0.5, 0.24], GOLD, [], { emissive: 0.7, detail: 10 }],
  ...Array.from({ length: 5 }, (_, n): PropPart => {
    const angle = (n / 5) * Math.PI * 2;
    const at = [-Math.sin(angle) * 0.34, Math.cos(angle) * 0.34, 0];
    return ['cyl', [0, 0.34, 0.42], GOLD, at, { emissive: 0.7, detail: 6, rot: [0, 0, angle] }];
  }),
];
const SPOT: readonly PropPart[] = [
  ['disc', [1.3], GOLD, [0, 0.1, 0], { alpha: 0.45, emissive: 0.5, detail: 24 }],
];
const SHADOW: readonly PropPart[] = [
  ['disc', [0.95], '#3a2140', [0, 0.12, 0], { alpha: 0.5, detail: 20 }],
];
/** Druckwelle eines Plumpses, 1 m Halbmesser. */
const SHOCK: readonly PropPart[] = [
  ['ring', [2, 0.16], SLOT_COLOR, [0, 0.16, 0], { emissive: 0.7, detail: 32 }],
];
const SHOCK_S = 0.32;

class HuepfburgHoppla extends KitMinigame<BurgLogic, BurgEvent> {
  private pools: Record<'star' | 'spot', NodePool<TransformNode>> | null = null;
  private readonly marks = new Map<Slot, Record<'shadow' | 'shock', TransformNode>>();
  private readonly shocks = new Map<Slot, { x: number; z: number; at: number }>();

  constructor() {
    super(INFO, 'burg', BurgLogic, BurgBot);
  }

  protected async build(stage: MinigameStage, _logic: BurgLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.86, targetY: 1.7 });
    await buildArena(stage, ARENA, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('huepfburg'), CASTLE, 'huepfburg', 0);
    await stage.pace();
    this.pools = {
      star: await propPool(stage, 'stern', STAR, R.stars),
      spot: await propPool(stage, 'sternfleck', SPOT, R.stars),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.marks.set(slot, {
        shadow: buildProp(stage, 'huepfschatten', SHADOW, slot),
        shock: buildProp(stage, 'druckwelle', SHOCK, slot, { slotColor, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BurgLogic): BurgEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.plump(slot) : null;
  }

  protected override status(slot: Slot, logic: BurgLogic) {
    const who = logic.hopper(slot);
    if (!who || isOut(who)) return undefined;
    return who.apex > R.hop.apex ? 'Hol den Stern!' : undefined;
  }

  protected override banner(logic: BurgLogic) {
    const best = Math.max(...logic.board.entries().map(({ score }) => score));
    return best >= R.goal - 3 ? `Noch ${R.goal - best} bis zum Sieg!` : undefined;
  }

  protected onEvent(event: BurgEvent, fx: Sdk.MinigameFx, logic: BurgLogic): void {
    switch (event.type) {
      case 'plump': {
        fx.sound('whoosh', { volume: 0.3, pitch: 0.8 });
        return;
      }
      case 'slam': {
        const { x, z, slot } = event.who;
        this.shocks.set(slot, { x, z, at: logic.clock.time });
        const hit = event.launched.length > 0;
        fx.sound(hit ? 'bump' : 'pop', { pitch: hit ? 0.8 : 0.6, volume: hit ? 0.9 : 0.4 });
        fx.burst('dust', { x, y: FLOOR + 0.2, z });
        if (hit) fx.shake(0.2);
        return;
      }
      case 'double': {
        fx.sound('score', { pitch: 0.8 });
        fx.burst('impact', { ...event.at, y: FLOOR + 0.6 });
        fx.shake(0.35);
        return;
      }
      case 'star': {
        const { id, x, z } = event.star;
        for (const pool of Object.values(this.pools ?? {})) pool.release(id);
        fx.sound('coin');
        fx.burst('sparkle', { x, y: FLOOR + R.starY, z }, GOLD);
        return;
      }
      case 'fall': {
        fx.sound('fall');
        fx.burst('dust', { x: event.who.x, y: 0.2, z: event.who.z });
        return;
      }
      case 'back':
        fx.sound('pop', { volume: 0.4 });
    }
  }

  protected sync(dt: number, logic: BurgLogic): void {
    const now = logic.clock.time;
    for (const { id, x, z, bornAt } of logic.stars) {
      const size = Math.min(1, (now - bornAt) / 0.25 + 0.05);
      const star = this.pools?.star.acquire(id);
      star?.position.set(x, FLOOR + R.starY + Math.sin(now * 2.4 + id) * 0.12, z);
      star?.scaling.setAll(size);
      if (star) star.rotation.y = Math.sin(now * 2 + id) * 0.5;
      const spot = this.pools?.spot.acquire(id);
      spot?.position.set(x, FLOOR, z);
      spot?.scaling.setAll(size);
    }
    for (const who of logic.hoppers) this.syncHopper(who, logic, now, dt);
  }

  private syncHopper(who: Hopper, logic: BurgLogic, now: number, dt: number): void {
    const out = isOut(who);
    const high = logic.height(who);
    const y = FLOOR + (out ? fallHeight(who, now, 3) : high);
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, who.z, who.heading, y);
    // Nach einem Plumps daneben liegt man lange platt.
    const flat = !out && now < who.flatUntil - R.plump.flatS;
    figure?.show({ stunned: flat, moving: high > 0.1 }, dt, this.over);
    const marks = this.marks.get(who.slot);
    if (!marks) return;
    marks.shadow.setEnabled(!out);
    marks.shadow.position.set(who.x, FLOOR, who.z);
    marks.shadow.scaling.setAll(Math.max(0.5, 1.1 - high * 0.14));
    const shock = this.shocks.get(who.slot);
    const p = shock ? (now - shock.at) / SHOCK_S : 1;
    marks.shock.setEnabled(p < 1 && !this.over);
    if (!shock || p >= 1) return;
    marks.shock.position.set(shock.x, FLOOR, shock.z);
    marks.shock.scaling.setAll(0.3 + p * (R.waveRadius - 0.3));
  }
}

export const huepfburgHoppla: Sdk.MinigameModule = {
  info: INFO,
  create: () => new HuepfburgHoppla(),
};
