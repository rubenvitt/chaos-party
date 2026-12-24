/**
 * Heißluft-Korridor (MG-058) – Ansicht: vier Ballons nebeneinander vor weitem Himmel. Der Korridor
 * ist ein leuchtendes Band quer durchs Bild, der helle Kern zählt doppelt. Gemessen wird am Korb.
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
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { HeissluftBot } from './bot.ts';
import { HEISSLUFT_KORRIDOR_INFO as INFO } from './info.ts';
import { HEISSLUFT_RULES as R, HeissluftLogic, type Balloon, type LuftEvent } from './logic.ts';

const MEADOW = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 1.6 });
/** Höhe in der Welt zur Höhe in der Logik. */
const SCALE = 0.72;
const high = (y: number) => 0.7 + y * SCALE;
const WICKER = '#b9823f';
const GOLD = '#ffd43b';
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

/** Ballon; Ursprung ist die Korbmitte, daran misst die Logik. */
const BALLOON: readonly PropPart[] = [
  ['ball', [1.9, 2.1, 1.9], SLOT_COLOR, [0, 3, 0], LACK],
  ['ball', [0.8, 2.13, 1.93], '#ffffff', [0, 3, 0], LACK],
  ['cyl', [0.95, 0.55, 0.5], SLOT_COLOR, [0, 1.95, 0], LACK],
  ['cyl', [0.95, 0.75, 0.66], WICKER, [0, -0.05, 0], MATT],
  ['ring', [0.98, 0.14], SLOT_COLOR, [0, 0.28, 0], LACK],
  ['cyl', [0.04, 0.04, 1.6], '#8a5a3c', [-0.4, 1, 0], { ...MATT, detail: 6 }],
  ['cyl', [0.04, 0.04, 1.6], '#8a5a3c', [0.4, 1, 0], { ...MATT, detail: 6 }],
];
const BURNER: readonly PropPart[] = [
  ['cyl', [0.02, 0.36, 0.8], '#ff8a1f', [0, 0, 0], { ...LACK, emissive: 0.9 }],
  ['cyl', [0.02, 0.2, 0.55], '#ffe14d', [0, -0.05, -0.12], { ...LACK, emissive: 1 }],
];
const band = (color: string, alpha: number, depth: number): readonly PropPart[] => [
  ['box', [13.6, 1, depth], color, [0, 0, 0], { alpha, emissive: 0.6 }],
];
const BIRD: readonly PropPart[] = [
  ['ball', [0.95, 0.55, 0.5], '#4b5fc9', [0, 0, 0], LACK],
  ['ball', [0.46], '#4b5fc9', [0.45, 0.2, 0], LACK],
  ['cyl', [0, 0.18, 0.34], '#ff9f1c', [0.78, 0.2, 0], { ...LACK, rot: [0, 0, -1.57] }],
  ['ball', [0.13], '#ffffff', [0.55, 0.3, -0.18], LACK],
  ['box', [0.5, 0.08, 1.3], '#8fa2ff', [-0.05, 0.1, 0], LACK],
];
const ARROW: readonly PropPart[] = [
  ['box', [0.4, 0.9, 0.12], '#ffffff', [0, -0.35, 0], { ...LACK, alpha: 0.85 }],
  ['cyl', [0, 1, 0.75], '#ffffff', [0, 0.45, 0], { ...LACK, detail: 3, alpha: 0.85 }],
];

type Craft = Record<'balloon' | 'burner', TransformNode>;

class HeissluftKorridor extends KitMinigame<HeissluftLogic, LuftEvent> {
  private readonly crafts = new Map<Slot, Craft>();
  private corridor: { wide: TransformNode; core: TransformNode } | null = null;
  private arrows: TransformNode[] = [];
  private birds: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'heissluft', HeissluftLogic, HeissluftBot);
  }

  protected async build(stage: MinigameStage, logic: HeissluftLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', MEADOW, { zoom: 0.98, targetY: 4.4 });
    await buildArena(stage, MEADOW, { ort: 'garten', kulisse: true });
    this.corridor = {
      wide: buildProp(stage, 'korridor', band('#7fe3ff', 0.34, 0.06), 0, { z: 1.4 }),
      core: buildProp(stage, 'korridormitte', band(GOLD, 0.5, 0.08), 0, { z: 1.3 }),
    };
    this.birds = await propPool(stage, 'vogel', BIRD, 4);
    this.arrows = [-4.35, 0, 4.35].map((x, n) =>
      buildProp(stage, 'boe', ARROW, n, { x: x === 0 ? 0 : x * 1.33, z: 0.9, hidden: true }),
    );
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const x = logic.balloon(slot)?.x ?? 0;
      await stage.pace();
      const balloon = buildProp(stage, 'ballon', BALLOON, slot, { x, slotColor });
      const at = { parent: balloon, y: 1.75, hidden: true };
      this.crafts.set(slot, { balloon, burner: buildProp(stage, 'brenner', BURNER, slot, at) });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 4.6 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: HeissluftLogic) {
    if (input.type !== 'press' && input.type !== 'release') return null;
    return input.button === 'a' ? logic.burn(slot, input.type === 'press') : null;
  }

  protected override status(slot: Slot, logic: HeissluftLogic) {
    const me = logic.balloon(slot);
    if (!me) return undefined;
    if (logic.clock.time < me.scaredUntil) return 'Vogel!';
    const off = Math.abs(me.y - logic.middle);
    if (off > logic.half) return me.y > logic.middle ? 'zu hoch' : 'zu tief';
    return off <= logic.half * R.core ? 'mittendrin ×2' : undefined;
  }

  protected override banner({ clock, gust }: HeissluftLogic) {
    if (clock.time < gust.from - R.gustNoticeS) return undefined;
    return gust.way > 0 ? 'Aufwind kommt!' : 'Fallwind kommt!';
  }

  protected onEvent({ type, slot }: LuftEvent, fx: Sdk.MinigameFx, logic: HeissluftLogic): void {
    switch (type) {
      case 'gust': {
        fx.sound('whoosh', { pitch: logic.gust.way > 0 ? 1.4 : 0.6 });
        return;
      }
      case 'bird': {
        fx.sound('pop', { volume: 0.3, pitch: 1.8 });
        return;
      }
      case 'scare': {
        const me = slot ? logic.balloon(slot) : undefined;
        fx.sound('bump', { volume: 0.6 });
        fx.burst('impact', { x: me?.x ?? 0, y: high(me?.y ?? 0), z: -0.5 });
      }
    }
  }

  protected sync(dt: number, logic: HeissluftLogic): void {
    const now = logic.clock.time;
    const { middle, half, gust } = logic;
    if (this.corridor) {
      const { wide, core } = this.corridor;
      wide.position.y = core.position.y = high(middle);
      wide.scaling.y = half * 2 * SCALE;
      core.scaling.y = half * 2 * R.core * SCALE;
    }
    const windy = now >= gust.from - R.gustNoticeS && !this.over;
    const drift = ((now * 2.2) % 1) * gust.way;
    for (const arrow of this.arrows) {
      arrow.setEnabled(windy);
      arrow.position.y = 4 + drift * 1.4;
      arrow.rotation.z = gust.way > 0 ? 0 : Math.PI;
    }
    const live = new Set<number>();
    for (const bird of this.over ? [] : logic.birds) {
      live.add(bird.id);
      const node = this.birds?.acquire(bird.id);
      if (!node) continue;
      node.position.set(bird.x, high(bird.y) + Math.sin(now * 9) * 0.08, -0.4);
      node.rotation.x = Math.sin(now * 16) * 0.5;
    }
    this.birds?.retain(live);
    for (const me of logic.balloons) this.syncOne(me, now, dt);
  }

  private syncOne(me: Balloon, now: number, dt: number): void {
    const craft = this.crafts.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!craft || !figure) return;
    const { balloon, burner } = craft;
    const scared = now < me.scaredUntil && !this.over;
    const y = high(me.y);
    balloon.position.y = y;
    balloon.rotation.z = scared ? Math.sin(now * 28) * 0.16 : Math.sin(now * 1.4 + me.x) * 0.03;
    burner.setEnabled(me.burning && !scared && !this.over);
    burner.scaling.y = 1 + Math.sin(now * 34) * 0.2;
    figure.place(me.x, 0, Math.PI, y - 0.15);
    figure.show({ stunned: scared, moving: false }, dt, this.over);
  }
}

export const heissluftKorridor: Sdk.MinigameModule = {
  info: INFO,
  create: () => new HeissluftKorridor(),
};
