/**
 * Autoscooter-Markt (MG-134) – Ansicht: schräg auf eine Bahn mit Lichterkette. Jeder Wagen trägt
 * die Slot-Farbe, das Heck ist rot gestreift, denn dort gibt es Birnen. In der Eisphase liegt
 * eine blaue Fläche auf der Bahn. Logik in `logic.ts`.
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
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { ScooterBot } from './bot.ts';
import { AUTOSCOOTER_MARKT_INFO as INFO } from './info.ts';
import {
  SCOOTER_ARENA,
  SCOOTER_RULES as R,
  ScooterLogic,
  type Scooter,
  type ScooterEvent,
} from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
const SEAT = 0.34;
const SMALL = 0.85;

const CAR: readonly PropPart[] = [
  ['ring', [1.26, 0.26], '#2b2b33', [0, 0.24, 0], { ...MATT, detail: 24 }],
  ['cyl', [1.16, 1.22, 0.34], SLOT_COLOR, [0, 0.3, 0], LACK],
  ['ball', [0.86, 0.5, 0.72], SLOT_COLOR, [0, 0.42, 0.34], LACK],
  ['box', [0.7, 0.62, 0.12], '#fff3d6', [0, 0.66, -0.42], LACK],
  // Heck: rot-weiß, dort lohnt sich ein Stoß.
  ['box', [0.86, 0.26, 0.14], '#ffffff', [0, 0.32, -0.62], LACK],
  ['box', [0.26, 0.27, 0.15], '#e0233d', [-0.22, 0.32, -0.625], LACK],
  ['box', [0.26, 0.27, 0.15], '#e0233d', [0.22, 0.32, -0.625], LACK],
  ['ball', [0.16], '#fff6a8', [-0.24, 0.48, 0.66], { ...LACK, emissive: 0.8 }],
  ['ball', [0.16], '#fff6a8', [0.24, 0.48, 0.66], { ...LACK, emissive: 0.8 }],
  ['cyl', [0.05, 0.05, 1.7], '#c9ced6', [0.34, 1.3, -0.5], LACK],
  ['ball', [0.2], '#ffd43b', [0.34, 2.18, -0.5], { ...LACK, emissive: 0.7 }],
];
const ICE: readonly PropPart[] = [
  [
    'box',
    [R.halfX * 2 + 0.4, 0.03, R.halfZ * 2 + 0.4],
    '#7fd4ff',
    [0, 0.03, 0],
    { finish: 'glanz', alpha: 0.8, emissive: 0.2 },
  ],
];
/** Lichterkette rings um die Bahn, als ein Mesh. */
const LIGHTS: readonly PropPart[] = Array.from({ length: 26 }, (_, n): PropPart => {
  const [w, d] = [R.halfX + 0.5, R.halfZ + 0.5];
  const along = ((n + 0.5) / 26) * 4 * (w + d);
  const edges = [
    [-w + along, d],
    [w, d - (along - 2 * w)],
    [w - (along - 2 * w - 2 * d), -d],
    [-w, -d + (along - 4 * w - 2 * d)],
  ];
  const side = along < 2 * w ? 0 : along < 2 * w + 2 * d ? 1 : along < 4 * w + 2 * d ? 2 : 3;
  const [x = 0, z = 0] = edges[side] ?? [];
  return ['ball', [0.22], '#ffd43b', [x, 0.42, z], { finish: 'lack', emissive: 0.7, detail: 8 }];
});

class AutoscooterMarkt extends KitMinigame<ScooterLogic, ScooterEvent> {
  private readonly cars = new Map<Slot, TransformNode>();
  private readonly gains = new Map<Slot, { bulbs: number; until: number }>();
  private ice: TransformNode | null = null;
  private lights: TransformNode | null = null;

  constructor() {
    super(INFO, 'scooter', ScooterLogic, ScooterBot);
  }

  protected async build(stage: MinigameStage, _logic: ScooterLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', SCOOTER_ARENA, { zoom: 0.84, targetY: 0.2 });
    await buildArena(stage, SCOOTER_ARENA, { ort: 'dachboden', kulisse: true });
    this.ice = buildProp(stage, 'eisbahn', ICE, 0, { hidden: true });
    this.lights = (await mergedPool(stage, 'lichterkette', LIGHTS, 1)).acquire(0);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.cars.set(slot, buildProp(stage, 'autoscooter', CAR, slot, { slotColor }));
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 2.05 });
      figure.root.scaling.scaleInPlace(SMALL);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: ScooterLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: ScooterLogic) {
    const gain = this.gains.get(slot);
    if (!gain || logic.clock.time > gain.until) return undefined;
    return gain.bulbs > 0 ? `+${gain.bulbs} Birnen` : `−${-gain.bulbs} Birnen`;
  }

  protected override banner(logic: ScooterLogic) {
    if (logic.floor === 'warnung') return 'Gleich wird es glatt!';
    if (logic.clock.finale) return 'Endspurt: doppelte Birnen!';
    return logic.floor === 'eis' ? 'Glatteis!' : undefined;
  }

  protected onEvent(event: ScooterEvent, fx: Sdk.MinigameFx, logic: ScooterLogic): void {
    switch (event.type) {
      case 'ice':
        fx.sound(event.phase === 'warn' ? 'buzz' : event.phase === 'on' ? 'whoosh' : 'tick');
        return;
      case 'finale':
        fx.sound('buzz');
        return;
      case 'spin':
        fx.sound('whoosh', { volume: 0.4, pitch: 1.4 });
        return;
      case 'bump': {
        const { speed, x, z } = event;
        fx.sound('bump', { volume: Math.min(0.8, speed * 0.12), pitch: 0.9 });
        fx.burst('impact', { x, y: 0.4, z });
        return;
      }
      case 'loot': {
        const { bulbs, by, from, x, z } = event;
        const until = logic.clock.time + 1.2;
        this.gains.set(by, { bulbs, until });
        this.gains.set(from, { bulbs: -bulbs, until });
        fx.sound('coin', { pitch: 0.9 + bulbs * 0.04 });
        fx.burst('stars', { x, y: 0.9, z }, '#ffd43b');
        fx.shake(0.08 + bulbs * 0.02);
      }
    }
  }

  protected sync(dt: number, logic: ScooterLogic): void {
    const now = logic.clock.time;
    const warns = logic.floor === 'warnung';
    this.ice?.setEnabled(logic.floor === 'eis' || (warns && Math.sin(now * 16) > 0));
    this.lights?.scaling.setAll(1 + Math.sin(now * 6) * 0.004);
    for (const car of logic.cars) this.syncCar(car, now, dt);
  }

  private syncCar(car: Scooter, now: number, dt: number): void {
    const { heading, slot, x, z } = car;
    const node = this.cars.get(slot);
    const hit = now - car.hitAt < 0.45 && !this.over;
    if (node) {
      node.position.set(x, hit ? Math.sin(((now - car.hitAt) / 0.45) * Math.PI) * 0.3 : 0, z);
      node.rotation.y = heading;
      // Frisch gerammt ist man kurz geschützt: Der Wagen blinkt.
      const safe = now < car.safeUntil && !this.over;
      node.scaling.setAll(safe ? 1 + Math.sin(now * 28) * 0.05 : 1);
    }
    const back = 0.12;
    const figure = this.figures.get(slot);
    const y = SEAT + (node?.position.y ?? 0);
    figure?.place(x - Math.sin(heading) * back, z - Math.cos(heading) * back, heading, y);
    const dizzy = Math.abs(car.spin) > R.spin.free;
    figure?.show({ stunned: dizzy || hit, moving: false }, dt, this.over);
  }
}

export const autoscooterMarkt: Sdk.MinigameModule = {
  info: INFO,
  create: () => new AutoscooterMarkt(),
};
