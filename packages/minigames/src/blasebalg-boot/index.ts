/**
 * Blasebalg-Boot (MG-218) – Ansicht: Die Kamera folgt den Booten über einen Teich. Links und rechts
 * am Heck sitzt je ein Blasebalg, der sich sichtbar wieder füllt. Über der nächsten Boje schwebt
 * ein Pfeil in der eigenen Farbe. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type KitCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BoatBot } from './bot.ts';
import { BLASEBALG_BOOT_INFO as INFO } from './info.ts';
import { BOAT_RULES as R, BUOYS, BoatLogic, POND, type Boat, type BoatEvent } from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;
/** Lage der Bälge am Heck. */
const BELLOWS = { side: 0.62, back: 0.5, y: 0.42 };

const WATER: readonly PropPart[] = [
  [
    'box',
    [R.halfX * 2 + 0.5, 0.06, R.halfZ * 2 + 0.5],
    '#4db4e8',
    [0, 0.02, 0],
    { finish: 'glanz', emissive: 0.2 },
  ],
  // Der Kurs als Kette heller Tupfen von Boje zu Boje.
  ...BUOYS.flatMap((from, n): PropPart[] => {
    const to = BUOYS[(n + 1) % BUOYS.length] ?? from;
    return [0.25, 0.5, 0.75].map((share): PropPart => {
      const at = [from.x + (to.x - from.x) * share, 0.06, from.z + (to.z - from.z) * share];
      return ['disc', [0.34], '#dff4ff', at, { detail: 14, emissive: 0.4 }];
    });
  }),
];
const BUOY: readonly PropPart[] = [
  ['cyl', [0.62, 0.9, 0.44], '#ff6b1a', [0, 0.2, 0], LACK],
  ['cyl', [0.4, 0.6, 0.36], '#ffffff', [0, 0.6, 0], LACK],
  ['ball', [0.36], '#ff6b1a', [0, 0.9, 0], LACK],
];
const ARROW: readonly PropPart[] = [
  ['cyl', [0.62, 0.02, 0.5], SLOT_COLOR, [0, 0, 0], { ...LACK, emissive: 0.6 }],
  ['cyl', [0.24, 0.24, 0.4], SLOT_COLOR, [0, 0.42, 0], { ...LACK, emissive: 0.6 }],
];
const BOAT: readonly PropPart[] = [
  ['box', [0.86, 0.34, 1.2], '#c98b4f', [0, 0.2, -0.05], MATT],
  ['ball', [0.86, 0.34, 1], '#c98b4f', [0, 0.2, 0.55], MATT],
  ['box', [0.96, 0.1, 1.24], SLOT_COLOR, [0, 0.38, -0.05], LACK],
  ['cyl', [0.08, 0.1, 1.9], '#8a5a3c', [0, 1.3, 0.42], MATT],
];
/** Segel, das sich mit dem Wind aus den Bälgen bläht (Skalierung in z). */
const SAIL: readonly PropPart[] = [
  ['ball', [1.3, 1.2, 0.5], SLOT_COLOR, [0, 0, 0.1], { ...MATT, detail: 14 }],
  ['ball', [0.62, 0.56, 0.52], '#ffffff', [0, 0, 0.12], { ...MATT, detail: 12 }],
];
const BALG: readonly PropPart[] = [
  ['box', [0.4, 0.08, 0.52], '#e0233d', [0, 0.5, 0], LACK],
  ['box', [0.34, 0.46, 0.44], '#5b3a22', [0, 0.25, 0], MATT],
  ['cyl', [0.1, 0.16, 0.34], '#ffd43b', [0, 0.12, 0.36], { ...LACK, rot: [Math.PI / 2] }],
];

interface Rig {
  readonly boat: TransformNode;
  readonly sail: TransformNode;
  readonly left: TransformNode;
  readonly right: TransformNode;
  readonly arrow: TransformNode;
}

class BlasebalgBoot extends KitMinigame<BoatLogic, BoatEvent> {
  private camera: KitCamera | null = null;
  private readonly rigs = new Map<Slot, Rig>();

  constructor() {
    super(INFO, 'blasebalg', BoatLogic, BoatBot);
  }

  protected async build(stage: MinigameStage, _logic: BoatLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', POND, { zoom: 1.45, targetY: 0.2 });
    this.camera.camera.beta = 0.8;
    await buildArena(stage, POND, { ort: 'teich', kulisse: true });
    buildProp(stage, 'wasser', WATER, 0);
    for (const [n, at] of BUOYS.entries()) buildProp(stage, 'boje', BUOY, n, at);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const boat = buildProp(stage, 'boot', BOAT, slot, { slotColor });
      const balg = (side: -1 | 1, key: string) => {
        const at = { x: side * BELLOWS.side, y: BELLOWS.y, z: -BELLOWS.back, parent: boat };
        return buildProp(stage, 'blasebalg', BALG, `${slot}${key}`, at);
      };
      this.rigs.set(slot, {
        ...{ boat, left: balg(-1, 'a'), right: balg(1, 'b') },
        sail: buildProp(stage, 'segel', SAIL, slot, { y: 1.5, z: 0.45, parent: boat, slotColor }),
        arrow: buildProp(stage, 'bojenpfeil', ARROW, slot, { slotColor }),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 2.2 });
      figure.root.scaling.scaleInPlace(0.85);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BoatLogic): BoatEvent | null {
    return input.type === 'press' ? logic.press(slot, input.button) : null;
  }

  protected override status(slot: Slot, logic: BoatLogic) {
    const boat = logic.boat(slot);
    return boat ? `Boje ${Math.min(boat.passed + 1, R.legs)} von ${R.legs}` : undefined;
  }

  protected onEvent(event: BoatEvent, fx: Sdk.MinigameFx, logic: BoatLogic): void {
    if (event.type === 'bump') {
      fx.sound('bump', { volume: 0.4 });
      fx.burst('splash', { x: event.x, y: 0.3, z: event.z }, '#dff4ff');
      return;
    }
    const boat = logic.boat(event.slot);
    const { heading = 0, x = 0, z = 0 } = boat ?? {};
    if (event.type === 'puff') {
      const { power, side } = event;
      // Halb volle Bälge klingen schlapp, so hört man, dass Warten lohnt.
      fx.sound('whoosh', { volume: 0.12 + power * 0.4, pitch: 0.7 + power * 0.6 });
      if (power < 0.4) return;
      const out = side === 'a' ? -BELLOWS.side : BELLOWS.side;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      const at = { x: x + cos * out - sin * 0.2, y: 0.8, z: z - sin * out - cos * 0.2 };
      fx.burst('smoke', at, '#ffffff');
    } else if (event.type === 'buoy') {
      fx.sound('score', { volume: 0.5 });
      fx.burst('sparkle', { x, y: 1, z }, '#ffd43b');
    } else {
      fx.sound('cheer');
      fx.burst('confetti', { x, y: 2, z });
    }
  }

  protected sync(dt: number, logic: BoatLogic): void {
    for (const [index, boat] of logic.boats.entries()) this.syncBoat(boat, index, logic, dt);
    this.camera?.follow(logic.boats, dt);
  }

  private syncBoat(boat: Boat, index: number, logic: BoatLogic, dt: number): void {
    const rig = this.rigs.get(boat.slot);
    if (!rig) return;
    const now = logic.clock.time;
    const { heading, spin, x, z } = boat;
    const bob = Math.sin(now * 2.4 + index * 1.7) * 0.04;
    rig.boat.position.set(x, bob, z);
    rig.boat.rotation.set(0, heading, -spin * 0.08);
    const speed = Math.hypot(boat.vx, boat.vz);
    rig.sail.scaling.z = 0.5 + Math.min(1.4, speed * 0.45);
    rig.left.scaling.y = 0.35 + 0.65 * logic.fill(boat, 'a');
    rig.right.scaling.y = 0.35 + 0.65 * logic.fill(boat, 'b');
    const goal = logic.target(boat);
    // Mehrere Pfeile an derselben Boje stehen nebeneinander.
    const beside = (index - (logic.boats.length - 1) / 2) * 0.62;
    rig.arrow.position.set(goal.x + beside, 1.75 + Math.sin(now * 5) * 0.14, goal.z);
    rig.arrow.setEnabled(!this.over);
    const figure = this.figures.get(boat.slot);
    const back = 0.22;
    const at = { x: x - Math.sin(heading) * back, z: z - Math.cos(heading) * back };
    const puffs = now - Math.max(boat.puffedAt.a, boat.puffedAt.b) < 0.18;
    figure?.place(at.x, at.z, heading, 0.42 + bob);
    figure?.show({ stunned: false, moving: false, dashing: puffs }, dt, this.over);
  }
}

export const blasebalgBoot: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BlasebalgBoot(),
};
