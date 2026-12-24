/**
 * Nussknacker (MG-110) – Ansicht: vier Tischchen auf der Dachbodenbühne. Am Schild hängt je Stein in
 * der Schale ein Kiesel, davor wächst der Haufen, den man verlieren kann.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { NussBot } from './bot.ts';
import { NUSSKNACKER_INFO as INFO } from './info.ts';
import { NUSS_RULES as R, NussLogic, type Bowl, type NussEvent } from './logic.ts';

const LOFT = arenaLayout({ form: 'eckig', halfX: 7.4, halfZ: 3.2 });
const LANE = 3.6;
const DESK = 1;
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const TABLE: readonly PropPart[] = [
  ['box', [3, 0.18, 1.9], '#a8662a', [0, DESK - 0.09, 0], MATT],
  ['box', [3.02, 0.14, 0.1], SLOT_COLOR, [0, DESK - 0.2, -0.94], LACK],
  ...[-1.3, 1.3].map((x): PropPart => [
    'box',
    [0.2, DESK - 0.18, 1.6],
    '#7a5230',
    [x, 0.42, 0],
    MATT,
  ]),
];
const DISH: readonly PropPart[] = [
  ['cyl', [1.5, 1, 0.4], '#5f8fc4', [0, 0.2, 0], LACK],
  ['cyl', [1.3, 1.3, 0.04], '#3f6796', [0, 0.4, 0], LACK],
];
const SIGN: readonly PropPart[] = [
  ['box', [2.1, 0.62, 0.08], '#fff6e0', [0, 0, 0], MATT],
  ['box', [2.24, 0.76, 0.06], '#7a5230', [0, 0, 0.03], MATT],
];
/** Nuss mit Ring; so sehen Nüsse in der Schale und auf dem Haufen gleich aus. */
const NUT: readonly PropPart[] = [
  ['ball', [0.34, 0.38, 0.34], '#c98b4f', [0, 0, 0], { ...LACK, detail: 10 }],
  ['ball', [0.12], '#c98b4f', [0, 0.2, 0], { ...LACK, detail: 6 }],
];
const KERNEL: readonly PropPart[] = [
  ['ball', [0.34, 0.22, 0.3], '#ffe0a3', [-0.07, 0, 0], { ...LACK, detail: 10 }],
  ['ball', [0.34, 0.22, 0.3], '#ffe0a3', [0.09, 0.02, 0.06], { ...LACK, detail: 10 }],
];
const PEBBLE: readonly PropPart[] = [
  ['ball', [0.38, 0.32, 0.3], '#6d7680', [0, 0, 0], { ...MATT, detail: 8 }],
];
const TOOTH: readonly PropPart[] = [
  ['box', [0.62, 0.5, 0.3], '#ffffff', [0, 0.1, 0], LACK],
  ['cyl', [0.26, 0.1, 0.4], '#ffffff', [-0.17, -0.28, 0], LACK],
  ['cyl', [0.26, 0.1, 0.4], '#ffffff', [0.17, -0.28, 0], LACK],
  ['box', [0.08, 0.5, 0.05], '#e0233d', [0.05, 0.12, -0.16], { ...LACK, rot: [0, 0, 0.5] }],
];

interface Desk extends Record<'tooth' | 'dish', TransformNode> {
  readonly x: number;
}

class Nussknacker extends KitMinigame<NussLogic, NussEvent> {
  private readonly desks = new Map<Slot, Desk>();
  private nuts: NodePool<TransformNode> | null = null;
  private kernels: NodePool<TransformNode> | null = null;
  private pebbles: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'nuss', NussLogic, NussBot);
  }

  protected async build(stage: MinigameStage, _logic: NussLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', LOFT, { zoom: 0.68, targetY: 1.2 });
    await buildArena(stage, LOFT, { ort: 'dachboden', kulisse: true });
    const count = ctx.players.length;
    this.nuts = await mergedPool(stage, 'nuss', NUT, count * R.bowl);
    this.kernels = await mergedPool(stage, 'nusskern', KERNEL, count * 8);
    this.pebbles = await mergedPool(stage, 'kiesel', PEBBLE, count * (R.stones[1] + 1));
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const x = (index - (count - 1) / 2) * LANE;
      buildProp(stage, 'tisch', TABLE, slot, { x, slotColor });
      buildProp(stage, 'etikett', SIGN, slot, { x, y: 0.42, z: -1.15 });
      this.desks.set(slot, {
        x,
        dish: buildProp(stage, 'schale', DISH, slot, { x: x - 0.55, y: DESK, z: 0.15 }),
        tooth: buildProp(stage, 'wackelzahn', TOOTH, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: NussLogic): NussEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.crack(slot) : logic.secure(slot);
  }

  protected override status(slot: Slot, logic: NussLogic) {
    const bowl = logic.bowl(slot);
    if (!bowl) return undefined;
    if (bowl.painUntil > 0) return 'Aua!';
    const pot = logic.bank.pot(slot);
    return pot > 0 ? `+${pot} geknackt` : undefined;
  }

  protected override banner({ clock }: NussLogic) {
    return clock.finale ? 'Endspurt, Nüsse zählen doppelt!' : undefined;
  }

  protected onEvent(event: NussEvent, fx: Sdk.MinigameFx): void {
    const { bowl } = event;
    const x = this.desks.get(bowl.slot)?.x ?? 0;
    const at = { x: x + 0.3, y: DESK + 0.7, z: -0.3 };
    const color = this.figures.get(bowl.slot)?.player.color;
    switch (event.type) {
      case 'crack': {
        fx.sound('hit', { volume: 0.4, pitch: 1 + bowl.nuts * 0.08 });
        fx.burst('dust', at, '#c98b4f');
        return;
      }
      case 'stone': {
        fx.sound('bump', { volume: 0.7, pitch: 0.7 });
        fx.burst('impact', at, '#6d7680');
        return;
      }
      case 'ouch': {
        fx.sound('fall', { volume: 0.8 });
        fx.burst('impact', { ...at, y: 2.6 });
        fx.shake(0.15);
        const to = event.gift ? this.desks.get(event.gift.to) : undefined;
        if (to) fx.burst('sparkle', { x: to.x, y: 2.6, z: 0.6 }, '#ffe0a3');
        return;
      }
      case 'bank': {
        fx.sound(event.nuts >= 15 ? 'score' : 'coin', { volume: 0.6 });
        fx.burst('sparkle', at, color);
        return;
      }
      case 'bowl': {
        fx.sound('pop', { volume: 0.3 });
      }
    }
  }

  protected sync(dt: number, logic: NussLogic): void {
    for (const pool of [this.nuts, this.kernels, this.pebbles]) pool?.releaseAll();
    for (const bowl of logic.bowls) this.syncBowl(bowl, logic, dt);
  }

  private syncBowl(bowl: Bowl, logic: NussLogic, dt: number): void {
    const desk = this.desks.get(bowl.slot);
    if (!desk) return;
    const now = logic.clock.time;
    const base = bowl.slot * 40;
    const hurt = bowl.painUntil > 0;
    // Von außen sieht alles nach Nuss aus: Was ein Stein ist, verrät nur das Etikett.
    for (let n = 0; n < bowl.rest.length; n++) {
      const ring = n < 6 ? 0.42 : n < 10 ? 0.24 : 0;
      const angle = n * 1.05 + (n < 6 ? 0 : 0.5);
      const y = DESK + 0.52 + (n < 6 ? 0 : n < 10 ? 0.24 : 0.44);
      const spot = { x: desk.x - 0.55 + Math.cos(angle) * ring, z: 0.15 + Math.sin(angle) * ring };
      this.nuts?.acquire(base + n).position.set(spot.x, y, spot.z);
    }
    if (!hurt) {
      for (let n = 0; n < Math.min(8, bowl.nuts); n++) {
        const spot = { x: desk.x + 0.5 + (n % 4) * 0.27, z: -0.55 + Math.floor(n / 4) * 0.4 };
        this.kernels?.acquire(base + n).position.set(spot.x, DESK + 0.14, spot.z);
      }
    }
    for (let n = 0; n < bowl.stones; n++) {
      const x = desk.x + (n - (bowl.stones - 1) / 2) * 0.4;
      // Auf einen Kiesel wurde schon gebissen: Er hängt tiefer.
      const bitten = n === 0 && (bowl.loose || hurt);
      this.pebbles?.acquire(base + n).position.set(x, bitten ? 0.24 : 0.44, bitten ? -1.32 : -1.2);
    }
    desk.tooth.setEnabled(bowl.loose);
    desk.tooth.position.set(desk.x + 1, 2.6, 0.7);
    desk.tooth.rotation.z = Math.sin(now * (hurt ? 26 : 9)) * 0.3;
    const figure = this.figures.get(bowl.slot);
    const chewing = now < bowl.readyAt && !hurt;
    figure?.place(desk.x, 1.55, Math.PI, chewing ? Math.abs(Math.sin(now * 16)) * 0.06 : 0);
    figure?.show({ stunned: hurt, moving: false }, dt, this.over);
  }
}

export const nussknacker: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Nussknacker(),
};
