/**
 * Kettenkarussell (MG-140) – Ansicht: Das Rad dreht sich in der Mitte, die Sitze hängen an Ketten
 * nach außen. Drei bunte Kreise am Boden zeigen die drei Abstände der Ringe, ein Fleck in
 * Slot-Farbe zeigt, über welchem Kreis man gerade fliegt. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { polar } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RideBot } from './bot.ts';
import { KETTENKARUSSELL_INFO as INFO } from './info.ts';
import {
  FAIR,
  RIDE_RULES as R,
  RideLogic,
  seatHeight,
  type Ring,
  type RideEvent,
  type Seat,
} from './logic.ts';

const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
/** Kreise und Ringe: innen blau, Mitte gelb, außen rot. */
const TRACK = ['#4dabf7', '#ffd43b', '#ff6b6b'] as const;
/** Hier hängen die Ketten am Dach. */
const HOOK = { reach: 2.1, y: 5 };
/** Ringe hängen in Griffhöhe über dem Sitz. */
const GRAB = 1.15;

const HUB: readonly PropPart[] = [
  ['cyl', [1.9, 2.1, 0.5], '#e8574d', [0, 0.25, 0], LACK],
  ['cyl', [0.7, 0.9, 4.8], '#fff3d6', [0, 2.6, 0], LACK],
  ['cyl', [0.76, 0.76, 0.3], '#ffd43b', [0, 1.8, 0], LACK],
  ['cyl', [0.74, 0.74, 0.3], '#4dabf7', [0, 3.2, 0], LACK],
];
const ROOF: readonly PropPart[] = [
  ['cyl', [0.3, HOOK.reach * 2 + 0.7, 1], '#e8574d', [0, 0.55, 0], { ...LACK, detail: 24 }],
  ['cyl', [HOOK.reach * 2 + 0.75, HOOK.reach * 2 + 0.75, 0.24], '#ffd43b', [0, 0, 0], LACK],
  ['ball', [0.5], '#ffd43b', [0, 1.2, 0], { ...LACK, emissive: 0.3 }],
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((n): PropPart => {
    const { x, z } = polar((n / 8) * Math.PI * 2, HOOK.reach + 0.4);
    return ['ball', [0.24], '#ffffff', [x, 0, z], { ...LACK, emissive: 0.6, detail: 8 }];
  }),
];
const CIRCLES: readonly PropPart[] = R.ringAt.map((reach, n): PropPart => {
  return ['ring', [reach * 2, 0.16], TRACK[n] ?? '#ffffff', [0, 0, 0], { ...MATT, detail: 48 }];
});
const CHAIR: readonly PropPart[] = [
  ['box', [0.72, 0.1, 0.62], SLOT_COLOR, [0, 0, 0], LACK],
  ['box', [0.72, 0.6, 0.1], SLOT_COLOR, [0, 0.3, -0.32], LACK],
  ['box', [0.72, 0.08, 0.08], '#ffffff', [0, 0.34, 0.32], LACK],
];
/** Kette der Länge 1 nach oben, das Spiel streckt und neigt sie. */
const CHAIN: readonly PropPart[] = [-0.24, 0.24].map((z): PropPart => {
  return ['cyl', [0.05, 0.05, 1], '#8f98a3', [0, 0.5, z], { finish: 'metall', detail: 5 }];
});
const SPOT: readonly PropPart[] = [
  ['disc', [0.95], SLOT_COLOR, [0, 0.13, 0], { detail: 22, emissive: 0.3 }],
];
/** Ring am Arm eines Pfostens, der außen neben seinem Kreis steht (Arm nach −x). */
const ringParts = (reach: number, color: string, gold: boolean): readonly PropPart[] => {
  const y = seatHeight(reach) + GRAB;
  const size = gold ? 1 : 0.8;
  const shine = { ...LACK, emissive: gold ? 0.6 : 0.3, detail: 20 };
  return [
    ['ring', [size, 0.14], gold ? '#ffc21f' : color, [0, y, 0], { ...shine, rot: [Math.PI / 2] }],
    ['box', [0.4, 0.08, 0.08], '#8a5a3c', [0.64, y, 0], MATT],
    ['cyl', [0.1, 0.14, y + 0.1], '#8a5a3c', [0.82, y / 2, 0], MATT],
    ['ball', [0.22], color, [0.82, y + 0.12, 0], LACK],
    ...(gold ? ([['ball', [0.3], '#fff6a8', [0, y, 0], shine]] satisfies PropPart[]) : []),
  ];
};

interface Rig {
  readonly chair: TransformNode;
  readonly chain: TransformNode;
  readonly spot: TransformNode;
}

class Kettenkarussell extends KitMinigame<RideLogic, RideEvent> {
  private roof: TransformNode | null = null;
  private readonly rigs = new Map<Slot, Rig>();
  /** Je Pfosten sechs Ringe zum Einblenden: drei Abstände, je bunt und golden. */
  private readonly rings = new Map<number, TransformNode[]>();

  constructor() {
    super(INFO, 'karussell', RideLogic, RideBot);
  }

  protected async build(stage: MinigameStage, logic: RideLogic, ctx: Sdk.MinigameContext) {
    const { camera } = createCamera(stage, 'seite', FAIR, { zoom: 0.98, targetY: 1.7 });
    camera.beta = 0.98;
    await buildArena(stage, FAIR, { ort: 'garten', kulisse: true });
    buildProp(stage, 'mitte', HUB, 0);
    buildProp(stage, 'kreise', CIRCLES, 0, { y: 0.06 });
    this.roof = buildProp(stage, 'dach', ROOF, 0, { y: HOOK.y });
    for (const { angle, id } of logic.rings) {
      const kinds: TransformNode[] = [];
      for (const [n, reach] of R.ringAt.entries()) {
        await stage.pace();
        const at = { ...polar(angle, reach), turn: -angle, hidden: true };
        const color = TRACK[n] ?? '#ffffff';
        kinds.push(
          buildProp(stage, 'ring', ringParts(reach, color, false), `${id}-${n}`, at),
          buildProp(stage, 'goldring', ringParts(reach, color, true), `${id}-${n}`, at),
        );
      }
      this.rings.set(id, kinds);
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.rigs.set(slot, {
        chair: buildProp(stage, 'sitz', CHAIR, slot, { slotColor }),
        chain: buildProp(stage, 'kette', CHAIN, slot),
        spot: buildProp(stage, 'flugfleck', SPOT, slot, { slotColor }),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.95 });
      figure.root.scaling.scaleInPlace(0.8);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RideLogic): RideEvent | null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: RideLogic) {
    const seat = logic.seat(slot);
    if (!seat) return undefined;
    if (logic.tangled(seat)) return 'verheddert!';
    if (logic.clock.time < seat.readyAt) return 'daneben';
    const left = R.goal - logic.board.get(slot);
    return left > 0 && left <= 5 ? `noch ${left}` : undefined;
  }

  protected override banner(logic: RideLogic) {
    return logic.clock.time < 4 ? `Wer hat zuerst ${R.goal} Ringe?` : undefined;
  }

  protected onEvent(event: RideEvent, fx: Sdk.MinigameFx, logic: RideLogic): void {
    if (event.type === 'back') {
      fx.sound('tick', { volume: 0.15, pitch: 1.4 });
      return;
    }
    const seat = logic.seat(event.type === 'tangle' ? event.a : event.slot);
    const place = seat ? logic.place(seat) : { x: 0, y: 1, z: 0 };
    const at = { ...place, y: place.y + GRAB };
    switch (event.type) {
      case 'ring':
        fx.sound('coin', { pitch: event.golden ? 1.3 : 1 });
        fx.burst(event.golden ? 'stars' : 'sparkle', at, event.golden ? '#ffc21f' : '#ffffff');
        return;
      case 'miss':
        fx.sound('whoosh', { volume: 0.3, pitch: 1.5 });
        return;
      case 'tangle':
        fx.sound('hit', { volume: 0.7 });
        fx.burst('impact', at);
        fx.shake(0.1);
        return;
      case 'done':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: at.y + 1 });
    }
  }

  protected sync(dt: number, logic: RideLogic): void {
    if (this.roof) this.roof.rotation.y = -logic.wheel;
    for (const ring of logic.rings) this.syncRing(ring, logic);
    for (const seat of logic.seats) this.syncSeat(seat, logic, dt);
  }

  private syncRing(ring: Ring, logic: RideLogic): void {
    const kind = R.ringAt.indexOf(ring.reach as (typeof R.ringAt)[number]) * 2 + +ring.golden;
    const hangs = logic.hangs(ring);
    for (const [n, node] of (this.rings.get(ring.id) ?? []).entries()) {
      node.setEnabled(hangs && n === kind);
    }
  }

  private syncSeat(seat: Seat, logic: RideLogic, dt: number): void {
    const rig = this.rigs.get(seat.slot);
    if (!rig) return;
    const now = logic.clock.time;
    const { x, y, z } = logic.place(seat);
    const angle = logic.angleOf(seat);
    const hook = polar(logic.wheel + seat.base, HOOK.reach);
    const tangled = logic.tangled(seat) && !this.over;
    const twist = tangled ? (now - seat.tangledUntil) * 11 : 0;
    // Fahrtrichtung ist quer zum Arm; draußen kippt der Sitz mit der Kette.
    rig.chair.position.set(x, y, z);
    rig.chair.rotation.y = -angle + twist;
    const [dx, dy, dz] = [hook.x - x, HOOK.y - y, hook.z - z];
    const flat = Math.hypot(dx, dz);
    rig.chain.position.set(x, y, z);
    rig.chain.rotation.set(0, Math.atan2(-dz, dx), -Math.atan2(flat, dy));
    rig.chain.scaling.y = Math.hypot(flat, dy);
    rig.spot.position.set(x, 0, z);
    const figure = this.figures.get(seat.slot);
    figure?.place(x, z, -angle + twist, y + 0.08);
    const grabs = now - seat.grabAt < 0.3;
    figure?.show({ stunned: tangled, moving: false, dashing: grabs }, dt, this.over);
  }
}

export const kettenkarussell: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kettenkarussell(),
};
