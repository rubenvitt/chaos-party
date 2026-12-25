/**
 * Vier-Arm-Waage (MG-076) – Ansicht: schräg auf eine Riesenwaage mitten in der Küche. Je mehr in
 * einer Schale liegt, desto tiefer hängt ihr Arm. Die Krone schwebt über der tiefsten.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, walkerFigureState } from '@chaos-party/minigame-kit';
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
import { WaageBot } from './bot.ts';
import { VIER_ARM_WAAGE_INFO as INFO } from './info.ts';
import { WAAGE_RULES as R, WaageLogic, type Load, type Pan, type WaageEvent } from './logic.ts';

const KITCHEN = arenaLayout({ form: 'rund', radius: R.bounds.radius });
/** Höhe des Drehpunkts und wie viel ein kg eine Schale senkt. */
const HUB = 3.3;
const REST = 1.75;
const PER_KG = 0.13;
const GOLD = '#ffc21f';
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 24 } as const;

const POST: readonly PropPart[] = [
  ['cyl', [0.5, 1.3, HUB], '#7a5cd6', [0, HUB / 2, 0], LACK],
  ['ball', [1], GOLD, [0, HUB, 0], LACK],
  ['ball', [0.45], '#e0233d', [0, HUB + 0.65, 0], LACK],
];
/** Arm von der Mitte nach +x, Länge 1. */
const ARM: readonly PropPart[] = [
  ['box', [1, 0.16, 0.2], '#e9e4ff', [0.5, 0, 0], { finish: 'metall' }],
];
const pan = (color: string): readonly PropPart[] => [
  ['cyl', [R.panR * 2, R.panR * 1.3, 0.22], color, [0, 0, 0], LACK],
  ['ring', [R.panR * 2.05, 0.16], '#ffffff', [0, 0.12, 0], { ...LACK, detail: 28 }],
  ...[0, 1, 2].map((n): PropPart => {
    const a = (n / 3) * Math.PI * 2 + 0.5;
    const at = [Math.cos(a) * R.panR * 0.5, 0.62, Math.sin(a) * R.panR * 0.5];
    const rot = [-Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62];
    return ['cyl', [0.05, 0.05, 1.25], '#ffffff', at, { ...MATT, detail: 6, rot }];
  }),
];
/** Bodenring unter der eigenen Schale. */
const SPOT: readonly PropPart[] = [
  ['ring', [R.reach * 1.7, 0.12], SLOT_COLOR, [0, 0.05, 0], { emissive: 0.4, detail: 32 }],
];
/**
 * Kugeln an den Gewichten: klein, aber 39 Gewichte mit bis zu vier davon. So fein wie die Säule
 * kosteten sie ohne JIT den größten Teil des Aufbaus, und die Bühne kam zu spät (CHAOS-108).
 */
const KNOB = { ...LACK, detail: 10 } as const;
const DOT = { emissive: 0.4, detail: 6 } as const;
const weight = (kg: number): readonly PropPart[] => {
  const size = 0.34 + kg * 0.1;
  const color = ['#5ec8f2', '#ff9f43', '#e0457b'][kg - 1] ?? GOLD;
  return [
    ['cyl', [size, size * 1.25, size], color, [0, size / 2, 0], LACK],
    ['ball', [size * 0.5], '#3a3345', [0, size * 1.12, 0], KNOB],
    // So viele Punkte wie kg.
    ...Array.from({ length: kg }, (_, n): PropPart => {
      const x = (n - (kg - 1) / 2) * 0.16;
      return ['ball', [0.12], '#ffffff', [x, size * 0.5, -size * 0.6], DOT];
    }),
  ];
};
const CROWN: readonly PropPart[] = [
  ['cyl', [0.75, 0.6, 0.28], GOLD, [0, 0, 0], { ...LACK, emissive: 0.5 }],
  ...[-0.28, 0, 0.28].map((x): PropPart => {
    return ['cyl', [0, 0.24, 0.34], GOLD, [x, 0.28, -0.1], { emissive: 0.6, detail: 8 }];
  }),
];

/** Plätze in der Schale. */
const HEAP = [
  [0, 0],
  [0.42, 0.1],
  [-0.38, 0.22],
  [0.1, -0.42],
  [-0.1, 0.46],
] as const;

interface Hanging {
  readonly arm: TransformNode;
  readonly pan: TransformNode;
  y: number;
}

class VierArmWaage extends KitMinigame<WaageLogic, WaageEvent> {
  private hanging: Hanging[] = [];
  private weights: NodePool<TransformNode>[] = [];
  private crown: TransformNode | null = null;

  constructor() {
    super(INFO, 'waage', WaageLogic, WaageBot);
  }

  protected async build(stage: MinigameStage, logic: WaageLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', KITCHEN, { zoom: 0.8 });
    await buildArena(stage, KITCHEN, { ort: 'kueche', kulisse: true });
    buildProp(stage, 'waagsaeule', POST, 0);
    for (const { index, owner, x, z } of logic.pans) {
      await stage.pace();
      const color = ctx.players.find(({ slot }) => slot === owner)?.color ?? '#b9b2c8';
      if (owner) buildProp(stage, 'schalenplatz', SPOT, index, { x, z, slotColor: color });
      this.hanging.push({
        arm: buildProp(stage, 'waagarm', ARM, index, { y: HUB }),
        pan: buildProp(stage, 'waagschale', pan(color), index, { x, y: REST, z }),
        y: REST,
      });
    }
    for (const kg of [1, 2, 3]) {
      this.weights.push(await propPool(stage, 'gewicht', weight(kg), 5 + ctx.players.length * 2));
    }
    this.crown = buildProp(stage, 'krone', CROWN, 0, { hidden: true });
    for (const player of ctx.players) {
      const figure = await SlotFigure.create(stage, player, { ringRadius: R.body });
      this.figures.set(player.slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: WaageLogic): WaageEvent | null {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.put(slot) : null;
  }

  protected override status(slot: Slot, logic: WaageLogic) {
    const own = logic.ownPan(slot);
    if (own && own.dumpAt !== null) return 'zu schwer!';
    if (own && own === logic.lowest) return 'am tiefsten';
    const kg = logic.carrier(slot)?.carries?.kg;
    return kg ? `trägt ${String(kg)} kg` : undefined;
  }

  protected override banner(logic: WaageLogic) {
    return logic.pans.some(({ dumpAt }) => dumpAt !== null) ? 'Da rutscht gleich was!' : undefined;
  }

  protected onEvent(event: WaageEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'grab') {
      fx.sound('pop', { volume: 0.4 });
      return;
    }
    const { index, x, z } = event.pan;
    const at = { x, y: (this.hanging[index]?.y ?? REST) + 0.4, z };
    switch (event.type) {
      case 'put': {
        fx.sound('hit', { volume: 0.6, pitch: 1.3 - event.kg * 0.2 });
        fx.burst('dust', at);
        return;
      }
      case 'point': {
        fx.sound('coin', { volume: 0.2 });
        return;
      }
      case 'lead': {
        fx.sound('score', { volume: 0.4 });
        fx.burst('sparkle', at, GOLD);
        return;
      }
      case 'warn': {
        fx.sound('buzz', { volume: 0.6 });
        return;
      }
      case 'dump': {
        fx.sound('fall');
        fx.burst('impact', at);
        fx.shake(0.2);
      }
    }
  }

  protected sync(dt: number, logic: WaageLogic): void {
    const now = logic.clock.time;
    const live = this.weights.map(() => new Set<number>());
    const lay = ({ id, kg }: Load, x: number, y: number, z: number) => {
      live[kg - 1]?.add(id);
      this.weights[kg - 1]?.acquire(id).position.set(x, y, z);
    };
    for (const load of logic.loads) lay(load, load.x, 0, load.z);
    for (const pan of logic.pans) this.syncPan(pan, logic, lay, now, dt);
    for (const who of logic.carriers) {
      const figure = this.figures.get(who.slot);
      figure?.place(who.x, who.z, who.heading);
      figure?.show(walkerFigureState(who, now), dt, this.over);
      const [dx, dz] = [Math.sin(who.heading) * 0.65, Math.cos(who.heading) * 0.65];
      if (who.carries) lay(who.carries, who.x + dx, 0.75, who.z + dz);
    }
    for (const [n, pool] of this.weights.entries()) pool.retain(live[n] ?? new Set());
    const { lowest } = logic;
    this.crown?.setEnabled(Boolean(lowest?.owner) && !this.over);
    if (!lowest) return;
    const y = (this.hanging[lowest.index]?.y ?? REST) + 1.75 + Math.sin(now * 4) * 0.08;
    this.crown?.position.set(lowest.x, y, lowest.z);
  }

  private syncPan(
    pan: Pan,
    logic: WaageLogic,
    lay: (load: Load, x: number, y: number, z: number) => void,
    now: number,
    dt: number,
  ): void {
    const view = this.hanging[pan.index];
    if (!view) return;
    const want = REST - Math.max(-6, Math.min(R.limit + 2, logic.tilt(pan))) * PER_KG;
    view.y += (want - view.y) * (dt === 0 ? 1 : Math.min(1, dt * 5));
    const shake = pan.dumpAt === null || this.over ? 0 : Math.sin(now * 42) * 0.07;
    view.pan.position.set(pan.x + shake, view.y, pan.z);
    view.pan.rotation.z = shake * 2;
    // Der Arm reicht vom Drehpunkt bis über die Schale.
    const drop = HUB - (view.y + 1.15);
    const flat = Math.hypot(pan.x, pan.z);
    view.arm.scaling.x = Math.hypot(flat, drop);
    view.arm.rotation.set(0, -Math.atan2(pan.z, pan.x), -Math.atan2(drop, flat));
    for (const [n, load] of pan.loads.entries()) {
      const [hx, hz] = HEAP[n % HEAP.length] ?? [0, 0];
      lay(load, pan.x + hx + shake, view.y + 0.1, pan.z + hz);
    }
  }
}

export const vierArmWaage: Sdk.MinigameModule = {
  info: INFO,
  create: () => new VierArmWaage(),
};
