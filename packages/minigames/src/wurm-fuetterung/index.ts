/**
 * Wurm-Fütterung (MG-189) – Ansicht: eine runde Insel, um die ein Riesenwurm schleicht. Über seinem
 * Maul schwebt die Frucht, die er haben will, daneben sein Hungerbalken. Jeder Biss macht die Insel
 * kleiner.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arcPosition, arenaLayout, isMoving, isStunned } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  CoopMinigame,
  createCamera,
  GoodsPools,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { WormBot } from './bot.ts';
import { WURM_FUETTERUNG_INFO as INFO } from './info.ts';
import { WORM_RULES as R, WormLogic, type WormEvent } from './logic.ts';

/** Die Insel der Vorlage ist nur so groß wie der kleinste Rest, den Rand baut das Spiel selbst. */
const CORE = arenaLayout({ form: 'insel', radius: R.smallest - 0.4, height: 0.15 });
/** Bis dorthin reicht der Teich, dort stehen weder Laternen noch Bäume. */
const SHORE = { ...CORE, area: { halfX: 11.5, halfZ: 8.6 } };
const TOP = 0.55;
const MATT = { finish: 'matt', detail: 20 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;

const POND: readonly PropPart[] = [
  ['disc', [26], '#38a3d8', [0, 0.02, 0], { ...MATT, detail: 48, scale: [1, 0.72, 1] }],
];
/** Insel mit Halbmesser 1, wird mit dem Biss kleiner. */
const ISLAND: readonly PropPart[] = [
  ['cyl', [2.06, 2.16, 0.5], '#d9b36a', [0, 0.25, 0], { ...MATT, detail: 48 }],
  ['cyl', [2, 2, 0.06], '#8fd16a', [0, TOP - 0.02, 0], { ...MATT, detail: 48 }],
];
const APPLE: readonly PropPart[] = [
  ['ball', [0.6, 0.56, 0.6], '#e8392e', [0, 0.28, 0], LACK],
  ['cyl', [0.06, 0.06, 0.2], '#7a5230', [0, 0.6, 0], MATT],
  ['ball', [0.24, 0.06, 0.14], '#3fa34d', [0.12, 0.62, 0], MATT],
];
const BANANA: readonly PropPart[] = [-0.6, -0.3, 0, 0.3, 0.6].map((turn): PropPart => {
  const at = [Math.sin(turn) * 0.5, 0.62 - Math.cos(turn) * 0.42, 0];
  return ['ball', [0.34, 0.22, 0.22], '#ffd43b', at, { ...LACK, rot: [0, 0, turn] }];
});
const GRAPES: readonly PropPart[] = [
  ...(
    [
      [-0.2, 0.52],
      [0, 0.54],
      [0.2, 0.52],
      [-0.1, 0.34],
      [0.1, 0.34],
      [0, 0.16],
    ] as const
  ).map(([x, y]): PropPart => ['ball', [0.28], '#7b4bd1', [x, y, 0], LACK]),
  ['cyl', [0.06, 0.06, 0.24], '#3fa34d', [0, 0.74, 0], MATT],
];
const FRUITS = [APPLE, BANANA, GRAPES];

/** Kopf mit offenem Maul in Richtung −z; der Hals ragt aus dem Wasser. */
const HEAD: readonly PropPart[] = [
  ['ball', [2.1, 1.8, 1.9], '#f07ab0', [0, 1.7, 0.3], LACK],
  ['ball', [1.8, 1.4, 1.8], '#d95f98', [0, 0.7, 0.7], LACK],
  ['ball', [1.3, 0.95, 0.7], '#5b1f3f', [0, 1.45, -0.5], MATT],
  ['ball', [0.7, 0.26, 0.6], '#ff9fc4', [0, 1.15, -0.62], LACK],
  ...[-0.36, 0, 0.36].map((x): PropPart => {
    return ['cyl', [0.2, 0, 0.26], '#ffffff', [x, 1.8, -0.72], { ...LACK, detail: 8 }];
  }),
  ['ball', [0.6], '#ffffff', [-0.48, 2.5, -0.1], LACK],
  ['ball', [0.6], '#ffffff', [0.48, 2.5, -0.1], LACK],
  ['ball', [0.28], '#2b2f4a', [-0.44, 2.52, -0.36], LACK],
  ['ball', [0.28], '#2b2f4a', [0.44, 2.52, -0.36], LACK],
];
const HUMP: readonly PropPart[] = [
  ['ball', [1.8, 1.5, 1.8], '#f07ab0', [0, 0.2, 0], LACK],
  ['ring', [1.72, 0.14], '#d95f98', [0, 0.3, 0], LACK],
];
const BUBBLE: readonly PropPart[] = [
  ['ball', [1.7, 1.5, 0.3], '#ffffff', [0, 0, 0.25], { ...MATT, emissive: 0.5 }],
  ['box', [2, 0.34, 0.1], '#2b2f4a', [0, -1.02, 0.1], MATT],
];
/** Balken der Länge 1, wächst von links nach rechts. */
const BAR: readonly PropPart[] = [
  ['box', [1, 0.22, 0.1], '#2fb344', [0.5, 0, 0], { ...LACK, emissive: 0.6 }],
];
const HUNGRY: readonly PropPart[] = [
  ['box', [1, 0.22, 0.1], '#ff4d3a', [0.5, 0, 0], { ...LACK, emissive: 0.8 }],
];

class WurmFuetterung extends CoopMinigame<WormLogic, WormEvent> {
  private goods: GoodsPools | null = null;
  private island: TransformNode | null = null;
  private head: TransformNode | null = null;
  private bubble: TransformNode | null = null;
  private bars: readonly [TransformNode, TransformNode] | null = null;
  private readonly humps: TransformNode[] = [];
  /** Wo der Kopf gerade ist (Winkel), er schwimmt der Logik weich hinterher. */
  private swim: number | null = null;

  constructor() {
    super(INFO, 'wurm', WormLogic, WormBot);
  }

  protected async build(stage: MinigameStage) {
    createCamera(stage, 'fest', CORE, {
      position: { x: 0, y: 13.2, z: -12.4 },
      target: { x: 0, y: 0.9, z: 0.5 },
    });
    await buildArena(stage, SHORE, { ort: 'teich', kulisse: false });
    buildProp(stage, 'teich', POND, 0);
    this.island = buildProp(stage, 'insel', ISLAND, 0);
    this.head = buildProp(stage, 'riesenwurm', HEAD, 0, { compact: true });
    for (let n = 0; n < 3; n++)
      this.humps.push(buildProp(stage, 'wurmbuckel', HUMP, n, { compact: true }));
    this.bubble = buildProp(stage, 'wunschblase', BUBBLE, 0, { compact: true });
    this.bars = [
      buildProp(stage, 'satt', BAR, 0, { parent: this.bubble }),
      buildProp(stage, 'hungrig', HUNGRY, 0, { parent: this.bubble }),
    ];
    this.goods = await GoodsPools.create(stage, 'frucht', FRUITS, 12);
    await this.addFigures(stage, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: WormLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: WormLogic) {
    const who = logic.feeder(slot);
    if (!who) return undefined;
    if (isStunned(who, logic.clock.time)) return 'bespuckt!';
    return who.pocket.length > 0 ? `trägt ${String(who.pocket.length)}` : undefined;
  }

  protected onEvent(event: WormEvent, fx: Sdk.MinigameFx, logic: WormLogic): void {
    const { mouth } = logic;
    const at = { x: mouth.x, y: 2, z: mouth.z };
    switch (event.type) {
      case 'pick': {
        fx.sound('pop', { volume: 0.5, pitch: 0.9 + event.who.pocket.length * 0.2 });
        return;
      }
      case 'throw': {
        fx.sound('whoosh', { volume: 0.6 });
        return;
      }
      case 'drop': {
        fx.sound('bump', { volume: 0.4 });
        return;
      }
      case 'fed': {
        fx.sound(event.count === R.most ? 'coin' : 'score', { pitch: 0.8 + event.count * 0.15 });
        fx.burst('sparkle', at, '#ffe14d');
        return;
      }
      case 'spit': {
        fx.sound('splash', { pitch: 1.3 });
        fx.burst('splash', { x: event.who.x, y: TOP + 1, z: event.who.z }, '#7bd15b');
        return;
      }
      case 'wish': {
        fx.sound('tick', { pitch: 0.8 });
        return;
      }
      case 'bite': {
        fx.sound('hit', { pitch: 0.6 });
        fx.burst('dust', at, '#d9b36a');
        fx.shake(0.2);
      }
    }
  }

  protected sync(dt: number, logic: WormLogic): void {
    const now = logic.clock.time;
    this.island?.scaling.set(logic.radius, 1, logic.radius);
    this.goods?.begin();
    for (const { freshAt, id, kind, x, z } of logic.fruits) {
      const size = Math.min(1, Math.max(0.05, 1 - (freshAt - now) * 1.2));
      this.goods?.put(kind, id, { x, y: TOP, z }, size, id);
    }
    for (const { from, id, kinds, start, to } of logic.meals)
      for (const [n, kind] of kinds.entries()) {
        const share = (now - start) / R.throwS - n * 0.06;
        const p = arcPosition({ ...from, y: 1.6 }, to, share, 2.4);
        this.goods?.put(kind, 1000 + id * 4 + n, { ...p, y: p.y + share }, 0.9);
      }
    for (const who of logic.feeders) {
      const { heading, pocket, slot, x, z } = who;
      const stunned = isStunned(who, now);
      this.pose(slot, { x, z, heading, y: TOP }, { stunned, moving: isMoving(who) }, dt);
      if (this.over) continue;
      const hand = { x: x + Math.sin(heading) * 0.45, z: z + Math.cos(heading) * 0.45 };
      for (const [n, kind] of pocket.entries())
        this.goods?.put(kind, 9000 + slot * 4 + n, { ...hand, y: TOP + 0.75 + n * 0.42 }, 0.75);
    }
    this.syncWorm(logic, now, dt);
    this.goods?.end();
  }

  private syncWorm(logic: WormLogic, now: number, dt: number): void {
    const { mouth, radius } = logic;
    const goal = Math.atan2(mouth.z, mouth.x);
    this.swim ??= goal;
    const turn = Math.atan2(Math.sin(goal - this.swim), Math.cos(goal - this.swim));
    this.swim += turn * (this.ctx?.testMode ? 1 : Math.min(1, dt * 6));
    const lunge = Math.max(0, 1 - (now - logic.biteAt) / 0.5);
    const far = radius + 1.5 - lunge * 1.2;
    const [x, z] = [Math.cos(this.swim) * far, Math.sin(this.swim) * far];
    this.head?.position.set(x, Math.sin(now * 2.4) * 0.1 - 0.1, z);
    // Das Maul zeigt zur Mitte der Insel.
    if (this.head) this.head.rotation.y = Math.atan2(x, z);
    for (const [n, hump] of this.humps.entries()) {
      const angle = this.swim + (n + 1) * 0.36;
      const out = radius + 1.9 + n * 0.25;
      hump.position.set(
        Math.cos(angle) * out,
        Math.sin(now * 2.4 - n) * 0.2 - 0.25 * n,
        Math.sin(angle) * out,
      );
    }
    const at = { x: x * 0.86, y: 4.3, z: z * 0.86 };
    this.bubble?.setEnabled(!this.over);
    this.bubble?.position.set(at.x, at.y, at.z);
    if (this.bubble) this.bubble.rotation.x = 0.75;
    const pulse = 1.5 + Math.sin(now * 5) * 0.08;
    const wish = this.over ? undefined : this.goods?.put(logic.wish, 99_999, at, pulse);
    wish?.position.set(at.x, at.y - 0.3, at.z - 0.35);
    if (wish) wish.rotation.x = 0.75;
    const hungry = logic.belly < 35;
    for (const [n, bar] of (this.bars ?? []).entries()) {
      bar.setEnabled(hungry === (n === 1));
      bar.position.set(-0.94, -1.02, 0);
      bar.scaling.x = Math.max(0.03, (logic.belly / 100) * 1.88);
    }
  }
}

export const wurmFuetterung: Sdk.MinigameModule = {
  info: INFO,
  create: () => new WurmFuetterung(),
};
