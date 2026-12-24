/**
 * Eichhörnchen-Schanze (MG-040) – Ansicht: schräg von hinten auf vier Schanzen am Waldrand. Das
 * Fähnchen wandert mit dem Wind über die Anlaufspur, bis es kurz vor dem Absprung steht. Im Flug
 * zeigt ein schrumpfender Ring am Boden, wann gelandet wird.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SchanzeBot } from './bot.ts';
import { EICHHOERNCHEN_SCHANZE_INFO as INFO } from './info.ts';
import { SCHANZE_RULES as R, SchanzeLogic, type SchanzeEvent, type Jumper } from './logic.ts';

const HILL = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: 2.7, length: 16 });
/** Anlauf: oben hinten, Tischkante vorn; danach die Wiese. */
const TOP = { y: 4.2, z: -7.4 };
const EDGE = { y: 1.7, z: -2.4 };
/** Meter im Spiel → Meter im Bild. */
const SCALE = 0.32;
const RED = '#e0233d';
const SNOW = '#f4e3bd';
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const SLOPE = Math.atan2(TOP.y - EDGE.y, EDGE.z - TOP.z);
const LENGTH = Math.hypot(TOP.y - EDGE.y, EDGE.z - TOP.z);
const RAMP: readonly PropPart[] = [
  [
    'box',
    [1.9, 0.2, LENGTH + 0.3],
    SNOW,
    [0, (TOP.y + EDGE.y) / 2 - 0.12, (TOP.z + EDGE.z) / 2],
    { ...MATT, rot: [SLOPE] },
  ],
  ...[-1, 1].map((side): PropPart => {
    const at = [side * 0.98, (TOP.y + EDGE.y) / 2 + 0.02, (TOP.z + EDGE.z) / 2];
    return ['box', [0.14, 0.3, LENGTH + 0.3], SLOT_COLOR, at, { ...LACK, rot: [SLOPE] }];
  }),
  ['box', [2.1, 0.24, 0.24], RED, [0, EDGE.y - 0.1, EDGE.z + 0.1], LACK],
  ['box', [0.24, EDGE.y, 0.24], '#7a5230', [-0.8, EDGE.y / 2 - 0.1, EDGE.z], MATT],
  ['box', [0.24, EDGE.y, 0.24], '#7a5230', [0.8, EDGE.y / 2 - 0.1, EDGE.z], MATT],
  // Weitenmarken alle fünf Meter.
  ...[1, 2, 3, 4, 5, 6].map((n): PropPart => {
    const at = [0, 0.03, EDGE.z + n * 5 * SCALE];
    return ['box', [2.1, 0.04, 0.09], n % 2 ? '#ffffff' : '#ffc21f', at, MATT];
  }),
];
const FLAG: readonly PropPart[] = [
  ['box', [1.7, 0.05, 0.3], '#58d66a', [0, 0.04, 0], { ...LACK, emissive: 0.6 }],
  ['cyl', [0.07, 0.07, 1.5], '#ffffff', [1.05, 0.75, 0], LACK],
  ['box', [0.06, 0.42, 0.66], '#58d66a', [1.05, 1.3, -0.33], { ...LACK, emissive: 0.4 }],
];
/** Skier unter den Füßen, beim Flug zum V gespreizt. */
const SKI: readonly PropPart[] = [
  ['box', [0.2, 0.06, 1.7], SLOT_COLOR, [0, 0, 0.15], LACK],
  ['box', [0.2, 0.06, 0.3], SLOT_COLOR, [0, 0.07, 1.1], { ...LACK, rot: [-0.5] }],
];
const RING: readonly PropPart[] = [
  ['ring', [1.3, 0.1], '#ffffff', [0, 0.08, 0], { detail: 28, emissive: 0.7 }],
];
const SPOT: readonly PropPart[] = [
  ['ring', [1.3, 0.12], SLOT_COLOR, [0, 0.07, 0], { detail: 28, emissive: 0.4 }],
  ['disc', [1.2], '#3a2415', [0, 0.05, 0], { alpha: 0.35, detail: 24 }],
];
/** Windsack am Rand, zeigt bei Rückenwind nach vorn (+Z). */
const WINDSOCK: readonly PropPart[] = [0, 1, 2, 3].map((n): PropPart => {
  const width = 0.6 - n * 0.1;
  const at = [0, 0, 0.25 + n * 0.42];
  return [
    'cyl',
    [width - 0.1, width, 0.42],
    n % 2 ? '#ffffff' : RED,
    at,
    { ...LACK, rot: [Math.PI / 2] },
  ];
});

type LaneProp = 'flag' | 'left' | 'right' | 'ring' | 'spot';

class EichhoernchenSchanze extends KitMinigame<SchanzeLogic, SchanzeEvent> {
  private readonly lanes = new Map<Slot, Record<LaneProp, TransformNode>>();
  private windsock: TransformNode | null = null;

  constructor() {
    super(INFO, 'schanze', SchanzeLogic, SchanzeBot);
  }

  protected async build(stage: MinigameStage, _logic: SchanzeLogic, ctx: Sdk.MinigameContext) {
    const { camera } = createCamera(stage, 'schraeg', HILL, { zoom: 0.62, targetY: 2 });
    // Weiter nach hinten schauen: Der Anlauf soll von ganz oben zu sehen sein.
    camera.target.z = -0.9;
    await buildArena(stage, HILL, { ort: 'wald', kulisse: true });
    this.windsock = buildProp(stage, 'windsack', WINDSOCK, 0, { x: 6, y: 3.6, z: EDGE.z });
    const mast: readonly PropPart[] = [
      ['cyl', [0.14, 0.2, 3.7], '#ffffff', [6, 1.8, EDGE.z], LACK],
    ];
    buildParts(stage, stage.node('mast'), mast, 'mast', 0);
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = this.laneX(index, ctx.players.length);
      const ramp = stage.node('schanze');
      ramp.position.x = x;
      buildParts(stage, ramp, RAMP, 'schanze', slot, slotColor);
      await stage.pace();
      const at = { x, slotColor };
      this.lanes.set(slot, {
        flag: buildProp(stage, 'faehnchen', FLAG, slot, at),
        left: buildProp(stage, 'ski', SKI, `${String(slot)}l`, at),
        right: buildProp(stage, 'ski', SKI, `${String(slot)}r`, at),
        ring: buildProp(stage, 'landering', RING, slot, { ...at, hidden: true }),
        spot: buildProp(stage, 'landeplatz', SPOT, slot, { ...at, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  private laneX(index: number, count: number): number {
    return (index - (count - 1) / 2) * 2.7;
  }

  /** Lage auf der Anlaufspur zur Zeit `at`: erst langsam, dann immer schneller. */
  private track(logic: SchanzeLogic, at: number) {
    const share = Math.max(0, Math.min(1, (at - logic.heat.startAt) / R.runS)) ** 1.5;
    return { y: TOP.y + (EDGE.y - TOP.y) * share, z: TOP.z + (EDGE.z - TOP.z) * share };
  }

  protected input(slot: Slot, input: MinigameInput, logic: SchanzeLogic): SchanzeEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: SchanzeLogic) {
    const who = logic.jumper(slot);
    return who && who.state !== 'run' ? `+${String(who.gained)} m` : undefined;
  }

  protected override banner(logic: SchanzeLogic) {
    const { serial, worth } = logic.heat;
    if (worth > 1) return 'Letzter Sprung zählt doppelt!';
    return `Sprung ${String(serial + 1)} von ${String(R.jumps)}`;
  }

  protected onEvent(event: SchanzeEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'heat': {
        fx.sound('go', { volume: 0.4 });
        return;
      }
      case 'off': {
        fx.sound(event.grade ? 'whoosh' : 'fall', { volume: event.grade ? 0.6 : 0.35 });
        if (event.grade === 'perfect') fx.burst('stars', this.at(event.who.slot, 0.5));
        return;
      }
      case 'land': {
        fx.sound('bump', { volume: 0.35 });
        fx.burst('dust', this.at(event.who.slot, 0.2), SNOW);
        return;
      }
      case 'posture': {
        fx.sound('coin', { pitch: event.grade === 'perfect' ? 1.2 : 0.9 });
        fx.burst('sparkle', this.at(event.who.slot, 1.4), '#ffc21f');
      }
    }
  }

  private at(slot: Slot, up: number) {
    const at = this.figures.get(slot)?.root.position;
    return { x: at?.x ?? 0, y: (at?.y ?? 0) + up, z: at?.z ?? 0 };
  }

  protected sync(dt: number, logic: SchanzeLogic): void {
    const now = logic.clock.time;
    if (this.windsock) {
      const { rotation } = this.windsock;
      const goal = 1.25 * (1 - logic.heat.wind) + Math.sin(now * 8) * 0.06;
      rotation.x += (goal - rotation.x) * Math.min(1, dt * 5);
    }
    for (const [index, who] of logic.jumpers.entries()) {
      this.syncOne(who, this.laneX(index, logic.jumpers.length), logic, now, dt);
    }
  }

  private syncOne(who: Jumper, x: number, logic: SchanzeLogic, now: number, dt: number): void {
    const lane = this.lanes.get(who.slot);
    if (!lane) return;
    const flag = this.track(logic, logic.flagNow());
    lane.flag.position.set(x, flag.y, flag.z);
    lane.flag.rotation.x = SLOPE;
    lane.flag.setEnabled(who.state === 'run' && !this.over);
    const off = this.track(logic, who.offAt);
    const landZ = EDGE.z + who.metres * SCALE;
    const share = Math.min(1, Math.max(0, (now - who.offAt) / (who.landAt - who.offAt)));
    const flying = who.state === 'fly';
    let { y, z } = this.track(logic, now);
    if (who.state !== 'run') {
      y = off.y * (1 - share) + Math.sin(share * Math.PI) * (0.5 + who.metres * 0.07);
      z = off.z + (landZ - off.z) * share;
    }
    const figure = this.figures.get(who.slot);
    figure?.place(x, z, 0, y + 0.08);
    const flop = who.state === 'landed' && who.posture === false;
    figure?.show({ stunned: flop, moving: false, dashing: flying }, dt, this.over);
    const tilt = who.state === 'run' ? SLOPE : flying ? (share - 0.45) * 0.7 : 0;
    for (const [ski, side] of [
      [lane.left, -1],
      [lane.right, 1],
    ] as const) {
      ski.position.set(x + side * 0.2, y + 0.06, z);
      ski.rotation.set(tilt, flying ? side * 0.22 : 0, 0);
    }
    lane.spot.setEnabled(flying && !this.over);
    lane.ring.setEnabled(flying && !this.over);
    lane.spot.position.set(x, 0, landZ);
    lane.ring.position.set(x, 0, landZ);
    const wide = 1 + Math.max(0, who.landAt - now) * 1.6;
    lane.ring.scaling.set(wide, 1, wide);
  }
}

export const eichhoernchenSchanze: Sdk.MinigameModule = {
  info: INFO,
  create: () => new EichhoernchenSchanze(),
};
