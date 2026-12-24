/**
 * Rolltreppen-Chaos (MG-083) – Ansicht: aufgeschnittenes Puppen-Kaufhaus von vorn. Grüne Pfeile
 * fahren hoch, rote runter; vor dem Umdrehen blinken sie. Die Rutschstangen gehen durch alle Etagen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RollBot } from './bot.ts';
import { ROLLTREPPEN_CHAOS_INFO as INFO } from './info.ts';
import { ROLL_RULES as R, RollLogic, type RollEvent, type Shopper } from './logic.ts';

const STORE = arenaLayout({ form: 'eckig', halfX: 8, halfZ: 2.2 });
/** Stockwerkshöhe und Größe der Figuren, damit sie samt Abzeichen hineinpassen. */
const FLOOR = 2.35;
const SMALL = 1;
const POLES = [-4, 4] as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const LEVEL_COLORS = ['#ffd18a', '#ff9f80', '#c9a0f0', '#8fd0f5', '#fff1c9'];

const SLOPE = Math.atan2(FLOOR, R.run);
const LENGTH = Math.hypot(FLOOR, R.run);
/** Treppe nach rechts oben, Mitte im Ursprung. */
const STAIR: readonly PropPart[] = [
  ['box', [LENGTH, 0.16, 1.3], '#5b6470', [0, 0, 0], { ...LACK, rot: [0, 0, SLOPE] }],
  ...Array.from({ length: 4 }, (_, n): PropPart => {
    const part = (n + 0.5) / 4 - 0.5;
    return ['box', [0.44, 0.12, 1.2], '#c9ced6', [part * R.run, part * FLOOR + 0.13, 0], LACK];
  }),
  ['box', [LENGTH, 0.1, 0.1], '#e0233d', [0, 0.62, 0.62], { ...LACK, rot: [0, 0, SLOPE] }],
];
/** Pfeil nach oben, das Spiel dreht ihn. */
function arrow(color: string): readonly PropPart[] {
  const look = { emissive: 0.75, detail: 3 } as const;
  return [
    ['cyl', [0, 0.62, 0.5], color, [0, 0.28, 0], { ...look, scale: [1, 1, 0.3] }],
    ['box', [0.24, 0.42, 0.14], color, [0, -0.14, 0], look],
  ];
}
const POLE: readonly PropPart[] = [
  ['cyl', [0.12, 0.12, FLOOR * 4 + 1.6], '#ffd43b', [0, FLOOR * 2 + 0.8, 0], LACK],
];

function floorPlate(level: number): readonly PropPart[] {
  const color = LEVEL_COLORS[level] ?? '#ffffff';
  return [
    ['box', [16.4, 0.16, 2.4], color, [0, -0.09, 0.8], MATT],
    ['box', [16.4, 0.2, 0.1], '#8a5a3c', [0, -0.09, -0.42], MATT],
  ];
}

interface StairNodes {
  readonly up: TransformNode;
  readonly down: TransformNode;
}

class RolltreppenChaos extends KitMinigame<RollLogic, RollEvent> {
  private readonly arrows: StairNodes[] = [];

  constructor() {
    super(INFO, 'rolltreppen', RollLogic, RollBot);
  }

  protected async build(stage: MinigameStage, logic: RollLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', STORE, {
      position: { x: 0, y: 6.6, z: -18 },
      target: { x: 0, y: 5.1, z: 0 },
    });
    await buildArena(stage, STORE, { ort: 'spielzimmer', kulisse: true });
    for (let level = 1; level <= R.levels; level++) {
      await stage.pace();
      buildProp(stage, 'stockwerk', floorPlate(level), level, { y: level * FLOOR });
    }
    for (const x of POLES) buildProp(stage, 'rutschstange', POLE, x, { x, z: 1.5 });
    for (const { id, level, foot, top } of logic.stairs) {
      await stage.pace();
      const at = { x: (foot + top) / 2, y: (level + 0.5) * FLOOR };
      const node = buildProp(stage, 'rolltreppe', STAIR, id, { ...at, z: 1.05 });
      if (top < foot) node.rotation.y = Math.PI;
      const sign = { ...at, y: at.y + 0.1, z: 0.36 };
      this.arrows.push({
        up: buildProp(stage, 'treppenpfeil', arrow('#3ddc6a'), `${String(id)}h`, sign),
        down: buildProp(stage, 'treppenpfeil', arrow('#ff4a3c'), `${String(id)}r`, sign),
      });
    }
    for (const player of ctx.players) {
      await stage.pace();
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.75 });
      figure.root.scaling.scaleInPlace(SMALL);
      figure.badge.scaling.setAll(0.8);
      this.figures.set(player.slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RollLogic): null {
    if (input.type === 'move') logic.steer(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: RollLogic) {
    const me = logic.shopper(slot);
    if (!me) return undefined;
    if (logic.sliding(me)) return 'rutscht';
    if (me.stair) return me.stair.up ? 'fährt hoch' : 'falsche Richtung';
    return undefined;
  }

  protected onEvent(event: RollEvent, fx: Sdk.MinigameFx, logic: RollLogic): void {
    if ('level' in event) {
      const pitch = 0.8 + event.level * 0.12;
      fx.sound(event.type === 'warn' ? 'tick' : 'buzz', { volume: 0.25, pitch });
      return;
    }
    const me = logic.shopper(event.slot);
    const at = { x: me?.x ?? 0, y: (me?.floor ?? 0) * FLOOR + 0.5, z: 0 };
    switch (event.type) {
      case 'top':
        fx.sound('score', { volume: 0.4, pitch: 0.9 + at.y * 0.04 });
        return;
      case 'down':
        fx.sound('lose', { volume: 0.25 });
        return;
      case 'roof':
        fx.sound('whoosh', { volume: 0.7 });
        fx.burst('stars', { ...at, y: FLOOR * 4 + 1 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: FLOOR * 3 });
    }
  }

  protected sync(dt: number, logic: RollLogic): void {
    const now = logic.clock.time;
    const blink = Math.floor(now * 8) % 2 === 0;
    for (const [index, { up, warned }] of logic.stairs.entries()) {
      const nodes = this.arrows[index];
      if (!nodes) continue;
      const shown = !warned || blink;
      // Der Pfeil wandert mit der Treppe, daran sieht man die Richtung auch ohne Farbe.
      const drift = ((now * 1.4) % 1) * 0.35 - 0.17;
      nodes.up.setEnabled(up && shown);
      nodes.down.setEnabled(!up && shown);
      nodes.down.rotation.z = Math.PI;
      const { level } = logic.stairs[index] ?? { level: 0 };
      nodes.up.position.y = (level + 0.5) * FLOOR + 0.1 + drift;
      nodes.down.position.y = (level + 0.5) * FLOOR + 0.1 - drift;
    }
    for (const [index, shopper] of logic.shoppers.entries()) {
      this.syncOne(shopper, index, logic, dt);
    }
  }

  private syncOne(shopper: Shopper, index: number, logic: RollLogic, dt: number): void {
    const figure = this.figures.get(shopper.slot);
    if (!figure) return;
    // Leicht hintereinander, damit sich keiner verdeckt.
    const z = -0.15 + index * 0.17;
    if (logic.sliding(shopper)) {
      const left = (shopper.slideUntil - logic.clock.time) / R.slideS;
      figure.place(shopper.x, 1.1, Math.PI, left * left * FLOOR * 4 + 0.05);
      figure.show({ stunned: false, dashing: true, moving: false }, dt, this.over);
      return;
    }
    const { along, facing, floor, stair, stick, x } = shopper;
    const y = (floor + along) * FLOOR + (stair ? 0.2 : 0.02);
    const looks = facing * 1.15;
    const moving = Math.hypot(stick.x, stick.y) > 0.25;
    figure.place(x, z, moving || stair ? looks : Math.PI, y);
    figure.show({ stunned: false, moving }, dt, this.over);
  }
}

export const rolltreppenChaos: Sdk.MinigameModule = {
  info: INFO,
  create: () => new RolltreppenChaos(),
};
