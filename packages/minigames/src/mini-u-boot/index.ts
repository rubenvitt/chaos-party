/**
 * Mini-U-Boot (MG-137) – Ansicht: ein Becken von der Seite. Muscheln mit großen Perlen liegen am
 * Grund, kleine Perlen schweben darüber. Der Balken über dem Boot ist die Luft, er wird rot, wenn
 * sie knapp ist. Logik in `logic.ts`.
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
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SubBot } from './bot.ts';
import { MINI_U_BOOT_INFO as INFO } from './info.ts';
import { SUB_RULES as R, SubLogic, TANK, type Sub, type SubEvent } from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
const GLASS = { finish: 'glanz', detail: 14 } as const;
const BAR = 1.2;
const [WIDTH, DEEP] = [R.halfX * 2 + 0.4, R.surface];

const WATER: readonly PropPart[] = [
  ['box', [WIDTH, DEEP, 0.2], '#3b9fd6', [0, DEEP / 2, 1.9], { ...MATT, emissive: 0.25 }],
  ['box', [WIDTH, 1.6, 0.22], '#2a6fa8', [0, 0.8, 1.88], { ...MATT, emissive: 0.2 }],
  ['box', [WIDTH, 0.1, 3.6], '#bdeaff', [0, DEEP, 0], { ...GLASS, alpha: 0.45, emissive: 0.3 }],
  ['box', [WIDTH, 0.24, 3.6], '#f2d98c', [0, 0.02, 0], MATT],
  ...[-1, 1].map((side): PropPart => {
    const at = [(side * WIDTH) / 2, DEEP / 2 + 0.2, 0];
    return ['box', [0.2, DEEP + 0.4, 3.8], '#dff4ff', at, { ...GLASS, alpha: 0.4 }];
  }),
  ...[-5.8, -2.1, 1.6, 6.2].flatMap((x, n): PropPart[] => [
    ['cyl', [0.05, 0.2, 1.3 + (n % 2) * 0.7], '#3f9a5a', [x, 0.7 + (n % 2) * 0.3, 1.4], MATT],
    ['cyl', [0.05, 0.18, 0.9], '#58b36a', [x + 0.32, 0.5, 1.3], { ...MATT, rot: [0, 0, -0.2] }],
  ]),
];
/** Boot mit Bug nach +x; das Fenster lässt Platz für die Figur im Turm. */
const SUB: readonly PropPart[] = [
  ['ball', [1.5, 0.86, 0.9], SLOT_COLOR, [0, 0, 0], LACK],
  ['ball', [0.5, 0.5, 0.5], '#dff4ff', [0.48, 0.04, -0.28], { ...GLASS, emissive: 0.25 }],
  ['ring', [0.52, 0.08], '#ffffff', [0.48, 0.04, -0.34], { ...LACK, rot: [Math.PI / 2] }],
  ['cyl', [0.62, 0.7, 0.34], SLOT_COLOR, [-0.08, 0.46, 0], LACK],
  ['ring', [0.64, 0.09], '#ffffff', [-0.08, 0.62, 0], LACK],
  ['box', [0.36, 0.5, 0.08], '#ffffff', [-0.7, 0.12, 0], LACK],
];
const SCREW: readonly PropPart[] = [
  ['box', [0.08, 0.62, 0.14], '#ffd43b', [0, 0, 0], LACK],
  ['box', [0.08, 0.14, 0.62], '#ffd43b', [0, 0, 0], LACK],
];
const AIR_BACK: readonly PropPart[] = [
  ['box', [BAR + 0.1, 0.24, 0.06], '#1d3347', [0, 0, 0.05], MATT],
];
const airBar = (color: string): readonly PropPart[] => [
  ['box', [BAR, 0.15, 0.08], color, [BAR / 2, 0, 0], { ...LACK, emissive: 0.55 }],
];
const SHELL: readonly PropPart[] = [
  ['ball', [0.86, 0.22, 0.7], '#ff9fc4', [0, -0.16, 0], MATT],
  ['ball', [0.86, 0.6, 0.16], '#ffc4da', [0, 0.1, 0.28], { ...MATT, rot: [0.3] }],
  ['ball', [0.42], '#ffffff', [0, 0.06, -0.04], { ...GLASS, emissive: 0.4 }],
];
const PEARL: readonly PropPart[] = [
  ['ball', [0.34], '#fff3d6', [0, 0, 0], { ...GLASS, emissive: 0.45 }],
];
const BUBBLE: readonly PropPart[] = [
  ['ball', [1.05], '#dff4ff', [0, 0, 0], { ...GLASS, alpha: 0.45, emissive: 0.35 }],
  ['ball', [0.22], '#ffffff', [-0.2, 0.25, -0.38], { ...GLASS, emissive: 0.6 }],
];

interface Rig {
  readonly sub: TransformNode;
  readonly screw: TransformNode;
  readonly back: TransformNode;
  readonly air: TransformNode;
  readonly low: TransformNode;
  readonly trapped: TransformNode;
}

class MiniUBoot extends KitMinigame<SubLogic, SubEvent> {
  private readonly rigs = new Map<Slot, Rig>();
  private shells: NodePool<TransformNode> | null = null;
  private pearls: NodePool<TransformNode> | null = null;
  private bubbles: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'uboot', SubLogic, SubBot);
  }

  protected async build(stage: MinigameStage, _logic: SubLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', TANK, { zoom: 0.75, targetY: 3.3 });
    await buildArena(stage, TANK, { ort: 'bad', kulisse: true });
    buildProp(stage, 'becken', WATER, 0);
    this.shells = await propPool(stage, 'muschel', SHELL, 7);
    this.pearls = await propPool(stage, 'perle', PEARL, 14);
    this.bubbles = await propPool(stage, 'blase', BUBBLE, 4);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.rigs.set(slot, {
        sub: buildProp(stage, 'uboot', SUB, slot, { slotColor }),
        screw: buildProp(stage, 'schraube', SCREW, slot),
        back: buildProp(stage, 'luftrahmen', AIR_BACK, slot),
        air: buildProp(stage, 'luft', airBar('#7ff0ff'), slot),
        low: buildProp(stage, 'luftknapp', airBar('#ff3b3b'), slot, { hidden: true }),
        trapped: buildProp(stage, 'luftblase', BUBBLE, slot, { scale: 1.9, hidden: true }),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.75 });
      figure.root.scaling.scaleInPlace(0.5);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SubLogic): SubEvent | null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: SubLogic) {
    const sub = logic.sub(slot);
    if (!sub) return undefined;
    const now = logic.clock.time;
    if (now < sub.faintUntil) return 'keine Luft!';
    if (now < sub.liftUntil) return 'in der Blase';
    return sub.air <= R.lowAir ? 'Luft holen!' : undefined;
  }

  protected onEvent(event: SubEvent, fx: Sdk.MinigameFx, logic: SubLogic): void {
    const sub = logic.sub(event.slot);
    const at = { x: sub?.x ?? 0, y: sub?.y ?? 0, z: 0 };
    switch (event.type) {
      case 'pearl': {
        const { worth, x, y } = event.pearl;
        const big = worth === R.big;
        fx.sound('coin', { volume: big ? 0.8 : 0.45, pitch: big ? 0.9 : 1.3 });
        fx.burst('sparkle', { x, y, z: 0 }, big ? '#ffc4da' : '#ffffff');
        return;
      }
      case 'shoot':
        fx.sound('pop', { volume: 0.5, pitch: 0.7 });
        return;
      case 'caught':
        fx.sound('splash', { volume: 0.7, pitch: 1.3 });
        fx.burst('splash', at, '#dff4ff');
        return;
      case 'faint':
        fx.sound('lose', { volume: 0.7 });
        fx.burst('splash', at, '#dff4ff');
        return;
      case 'low':
        fx.sound('buzz', { volume: 0.45, pitch: 1.3 });
        return;
      case 'breath':
        fx.sound('splash', { volume: 0.25, pitch: 1.6 });
    }
  }

  protected sync(dt: number, logic: SubLogic): void {
    const now = logic.clock.time;
    this.shells?.recycle();
    this.pearls?.recycle();
    for (const { freeAt, id, worth, x, y } of logic.pearls) {
      const node = (worth === R.big ? this.shells : this.pearls)?.acquire(id);
      const sway = worth === R.big ? 0 : Math.sin(now * 2 + id) * 0.08;
      node?.position.set(x, y + sway, 0);
      node?.scaling.setAll(now < freeAt ? 0.7 : 1);
    }
    this.shells?.sweep();
    this.pearls?.sweep();
    this.bubbles?.recycle();
    for (const { id, x, y } of logic.bubbles) {
      this.bubbles?.acquire(id).position.set(x, y + Math.sin(now * 12) * 0.06, 0);
    }
    this.bubbles?.sweep();
    for (const sub of logic.subs) this.syncSub(sub, logic, dt);
  }

  private syncSub(sub: Sub, logic: SubLogic, dt: number): void {
    const rig = this.rigs.get(sub.slot);
    if (!rig) return;
    const now = logic.clock.time;
    const { air, vx, vy, way, x, y } = sub;
    const helpless = logic.helpless(sub) && !this.over;
    const roll = helpless
      ? Math.sin(now * 9) * 0.35
      : Math.max(-0.4, Math.min(0.4, vy * 0.1)) * way;
    rig.sub.position.set(x, y, 0);
    rig.sub.rotation.z = roll;
    rig.sub.scaling.x = way;
    rig.screw.position.set(x - way * 0.92 * Math.cos(roll), y - way * 0.92 * Math.sin(roll), 0);
    rig.screw.rotation.x += dt * (4 + Math.hypot(vx, vy) * 6);
    const low = air <= R.lowAir;
    rig.back.position.set(x, y + 1.62, -0.6);
    rig.air.setEnabled(!low);
    rig.low.setEnabled(low);
    for (const bar of [rig.air, rig.low]) {
      bar.position.set(x - BAR / 2, y + 1.62, -0.6);
      bar.scaling.x = Math.max(0.02, air);
    }
    rig.trapped.setEnabled(now < sub.liftUntil && !this.over);
    rig.trapped.position.set(x, y + 0.2, 0);
    const figure = this.figures.get(sub.slot);
    figure?.place(x - way * 0.08, 0, Math.PI - way * 0.7, y + 0.42);
    figure?.show({ stunned: helpless, moving: false }, dt, this.over);
  }
}

export const miniUBoot: Sdk.MinigameModule = {
  info: INFO,
  create: () => new MiniUBoot(),
};
