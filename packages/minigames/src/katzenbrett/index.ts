/**
 * Katzenbrett (MG-209) – Ansicht: vier Bretter über dem Teich, von der Seite. Auf jedem döst eine
 * Katze. Blubbert es an einer Seite, springt dort gleich ein Fisch, und sie lehnt sich hin.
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
import { KatzenBot } from './bot.ts';
import { KATZENBRETT_INFO as INFO } from './info.ts';
import { KATZEN_RULES as R, KatzenLogic, type Cat, type KatzenEvent } from './logic.ts';

const POND = arenaLayout({ form: 'eckig', halfX: 7.2, halfZ: 2.4 });
const LANE = 3.6;
/** Halbe Brettlänge, Höhe des Drehpunkts, größte Neigung. */
const HALF = 1.32;
const PIVOT = 2.3;
const TILT = 0.34;
const FUR = '#ff9d4d';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const WATER: readonly PropPart[] = [
  ['box', [POND.area.halfX * 2 - 1.4, 0.24, 4], '#3b8fd1', [0, 0.12, 0], { finish: 'glanz' }],
];
const POST: readonly PropPart[] = [
  ['cyl', [0.3, 0.5, PIVOT], '#8a5a3c', [0, PIVOT / 2, 0.1], MATT],
  ['cyl', [0.34, 0.34, 1.2], '#ffc21f', [0, PIVOT - 0.08, 0], { ...LACK, rot: [1.57] }],
];
const PLANK: readonly PropPart[] = [
  ['box', [HALF * 2, 0.14, 1.1], '#d9a566', [0, 0, 0], MATT],
  // Kissen in der Mitte: Hier schnurrt sie doppelt.
  ['box', [HALF * R.middle * 2 + 0.3, 0.06, 1.14], SLOT_COLOR, [0, 0.09, 0], LACK],
];
const CAT: readonly PropPart[] = [
  ['ball', [0.95, 0.5, 0.62], FUR, [0, 0.24, 0], MATT],
  ['ball', [0.46, 0.42, 0.42], FUR, [-0.42, 0.42, -0.12], MATT],
  ['cyl', [0, 0.17, 0.2], FUR, [-0.55, 0.66, -0.1], { ...MATT, detail: 4 }],
  ['cyl', [0, 0.17, 0.2], FUR, [-0.3, 0.66, -0.1], { ...MATT, detail: 4 }],
  ['box', [0.12, 0.03, 0.03], '#3a2418', [-0.5, 0.44, -0.33], MATT],
  ['box', [0.12, 0.03, 0.03], '#3a2418', [-0.33, 0.44, -0.33], MATT],
  ['ball', [0.13, 0.52, 0.5], '#ffffff', [0.12, 0.25, 0], MATT],
  ['ball', [0.62, 0.16, 0.16], FUR, [0.55, 0.14, -0.28], MATT],
];
const FISH: readonly PropPart[] = [
  ['ball', [0.62, 0.34, 0.24], '#5fd0ff', [0, 0, 0], LACK],
  ['cyl', [0, 0.36, 0.3], '#38a5e0', [0.38, 0, 0], { ...LACK, detail: 4, rot: [0, 0, 1.57] }],
  ['ball', [0.09], '#1d1410', [-0.2, 0.06, -0.11], LACK],
];
const BUBBLES: readonly PropPart[] = [
  ['ball', [0.24], '#ffffff', [0, 0, 0], { emissive: 0.4, alpha: 0.8, detail: 10 }],
  ['ball', [0.16], '#ffffff', [0.2, 0.16, 0], { emissive: 0.4, alpha: 0.8, detail: 10 }],
  ['ball', [0.18], '#ffffff', [-0.17, 0.24, 0], { emissive: 0.4, alpha: 0.8, detail: 10 }],
];
/** Schnurrzeichen über der Katze. */
const PURR: readonly PropPart[] = [
  ['ball', [0.2], '#ff6fa5', [-0.08, 0.08, 0], { emissive: 0.6, detail: 12 }],
  ['ball', [0.2], '#ff6fa5', [0.08, 0.08, 0], { emissive: 0.6, detail: 12 }],
  ['cyl', [0.3, 0, 0.26], '#ff6fa5', [0, -0.1, 0], { emissive: 0.6, detail: 12 }],
];

type Nook = Record<'plank' | 'cat' | 'fish' | 'bubbles' | 'purr', TransformNode> & {
  readonly x: number;
};

class Katzenbrett extends KitMinigame<KatzenLogic, KatzenEvent> {
  private readonly nooks = new Map<Slot, Nook>();

  constructor() {
    super(INFO, 'katzen', KatzenLogic, KatzenBot);
  }

  protected async build(stage: MinigameStage, _logic: KatzenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', POND, { zoom: 0.72, targetY: 2.4 });
    await buildArena(stage, POND, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('teich'), WATER, 'teich', 0);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'brettpfosten', POST, slot, { x });
      this.nooks.set(slot, {
        x,
        plank: buildProp(stage, 'katzenbrett', PLANK, slot, { x, y: PIVOT + 0.12, slotColor }),
        cat: buildProp(stage, 'katze', CAT, slot),
        fish: buildProp(stage, 'fisch', FISH, slot, { hidden: true }),
        bubbles: buildProp(stage, 'blasen', BUBBLES, slot, { hidden: true }),
        purr: buildProp(stage, 'schnurrherz', PURR, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 1.75 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KatzenLogic): null {
    if (input.type !== 'press' && input.type !== 'release') return null;
    return logic.press(slot, input.button, input.type === 'press');
  }

  protected override status(slot: Slot, logic: KatzenLogic) {
    const cat = logic.cat(slot);
    if (!cat) return undefined;
    if (cat.wetUntil > 0) return 'nasse Katze';
    if (Math.abs(cat.at) < R.middle) return 'schnurrt';
    return Math.abs(cat.at) > 0.7 ? 'sie rutscht!' : undefined;
  }

  protected onEvent(event: KatzenEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'bubbles': {
        fx.sound('pop', { pitch: 1.6, volume: 0.5 });
        return;
      }
      case 'jump': {
        fx.sound('whoosh', { pitch: 1.3, volume: 0.5 });
        for (const { x } of this.nooks.values()) {
          fx.burst('splash', { x: x + event.side * (HALF + 0.35), y: 0.4, z: -0.3 });
        }
        return;
      }
      case 'splash': {
        const x = (this.nooks.get(event.slot)?.x ?? 0) + event.side * (HALF + 0.4);
        fx.sound('splash');
        fx.burst('splash', { x, y: 0.5, z: 0 });
        fx.shake(0.1);
        return;
      }
      case 'back': {
        fx.sound('pop', { volume: 0.4 });
        return;
      }
      case 'turn': {
        fx.sound('tick', { pitch: 0.6, volume: 0.25 });
        return;
      }
      case 'purr':
        fx.sound('coin', { volume: 0.12 });
    }
  }

  protected sync(dt: number, logic: KatzenLogic): void {
    for (const cat of logic.cats) this.syncOne(cat, logic, dt);
  }

  private syncOne(me: Cat, logic: KatzenLogic, dt: number): void {
    const nook = this.nooks.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!nook || !figure) return;
    const now = logic.clock.time;
    const { bubbles, cat, fish, plank, purr, x } = nook;
    const roll = -me.tilt * TILT;
    plank.rotation.z = roll;
    const wet = me.wetUntil > 0;
    const side = me.at < 0 ? -1 : 1;
    if (wet) {
      // Im Wasser guckt nur noch der Kopf heraus.
      cat.position.set(x + side * (HALF + 0.45), Math.sin(now * 6) * 0.06 - 0.05, -0.2);
      cat.rotation.z = 0;
    } else {
      const along = me.at * HALF;
      const y = PIVOT + 0.24 + along * Math.sin(roll);
      cat.position.set(x + along * Math.cos(roll), y, 0);
      cat.rotation.z = roll - logic.pull * 0.05;
      const breath = 1 + Math.sin(now * 3 + me.slot) * 0.03;
      cat.scaling.set(1, breath, 1);
    }
    purr.setEnabled(!wet && Math.abs(me.at) < R.middle && !this.over);
    purr.position.set(cat.position.x, cat.position.y + 1.05 + Math.sin(now * 4) * 0.06, -0.2);
    const { fish: jump } = logic;
    const soon = jump !== null && now < jump.jumpsAt && !this.over;
    const leaping = jump !== null && now >= jump.jumpsAt && !this.over;
    bubbles.setEnabled(soon);
    fish.setEnabled(leaping);
    figure.place(x + 0.74, -0.75, Math.PI, 0.24);
    figure.show({ stunned: false, moving: false }, dt, this.over);
    if (!jump) return;
    const at = x + jump.side * (HALF + 0.35);
    bubbles.position.set(at, 0.35 + ((now * 1.6) % 0.4), -0.3);
    const p = Math.min(1, (now - jump.jumpsAt) / R.jumpS);
    fish.position.set(at, 0.2 + 4 * 2.5 * p * (1 - p), -0.3);
    fish.scaling.x = jump.side;
    fish.rotation.z = jump.side * (p - 0.5) * 2.4;
  }
}

export const katzenbrett: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Katzenbrett(),
};
