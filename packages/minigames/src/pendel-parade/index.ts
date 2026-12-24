/**
 * Pendel-Parade (MG-013) – Ansicht: ein Steg über dem Teich, seitlich von schräg oben. Fünf
 * Bojen an Galgen schwingen quer darüber; eine Lampe blinkt, bevor eine den Takt wechselt. Wer
 * getroffen wird, planscht neben dem Steg.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isLaneMoving } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PendelBot } from './bot.ts';
import { PENDEL_PARADE_INFO as INFO } from './info.ts';
import {
  PENDEL_RULES as R,
  PendelLogic,
  bobZ,
  type Crosser,
  type PendelEvent,
  type Pendulum,
} from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 1, halfZ: 4.6 });
const WATER = '#3b9fd8';
const MATT = { finish: 'matt', detail: 14 } as const;
/** Aufhängung und Seillänge: Unten streift die Boje knapp über den Steg. */
const PIVOT_Y = 5.8;
const ROPE = 4.9;
const DECK = 0.42;

const PIER: readonly PropPart[] = [
  ['box', [R.halfX * 2 + 2.6, 0.06, 9.8], WATER, [0, 0.03, 0], { finish: 'glanz' }],
  // Steg aus Bohlen zwischen den Ufern.
  ...Array.from({ length: 20 }, (_, n): PropPart => {
    const width = (R.bankX * 2) / 20;
    const color = n % 2 === 0 ? '#c08a52' : '#b17a43';
    return ['box', [width - 0.06, 0.16, 3], color, [(n - 9.5) * width, DECK - 0.08, 0], MATT];
  }),
  ...[-6.4, -4.2, -1.4, 1.4, 4.2, 6.4].flatMap((x): PropPart[] => [
    ['cyl', [0.28, 0.28, 0.9], '#6b4428', [x, 0.1, -1.45], MATT],
    ['cyl', [0.28, 0.28, 0.9], '#6b4428', [x, 0.1, 1.45], MATT],
  ]),
  // Zwei Ufer mit Fahne.
  ...[-1, 1].flatMap((side): PropPart[] => [
    ['box', [2.4, 0.5, 4.6], '#7ccf5a', [side * (R.bankX + 1.15), DECK - 0.24, 0], MATT],
    ['cyl', [0.1, 0.1, 2.6], '#ffffff', [side * (R.bankX + 1.7), DECK + 1.3, 1.9], MATT],
    ['box', [0.9, 0.55, 0.06], '#ffd43b', [side * (R.bankX + 1.28), DECK + 2.3, 1.9]],
  ]),
  // Seerosen.
  ...[-6.8, -3.6, 0.6, 3.4, 7].map((x, n): PropPart => {
    return ['cyl', [0.9, 0.9, 0.06], '#4f9a3a', [x, 0.08, n % 2 ? -3.6 : -2.9], MATT];
  }),
  // Galgen: Pfosten hinten, Ausleger bis über den Steg.
  ...R.pendulums.flatMap((x): PropPart[] => [
    ['cyl', [0.26, 0.34, PIVOT_Y + 0.2], '#8a5a3c', [x, (PIVOT_Y + 0.2) / 2, 4.5], MATT],
    ['box', [0.22, 0.24, 4.9], '#8a5a3c', [x, PIVOT_Y + 0.14, 2.2], MATT],
    ['box', [0.16, 0.16, 1.9], '#8a5a3c', [x, PIVOT_Y - 0.6, 3.9], { ...MATT, rot: [0.8] }],
  ]),
];
/** Pendel, hängt vom Drehpunkt nach unten. */
const PENDULUM: readonly PropPart[] = [
  ['cyl', [0.09, 0.09, ROPE - 0.5], '#f3e3c2', [0, -(ROPE - 0.5) / 2, 0], { detail: 8 }],
  ['ball', [R.bobRadius * 2], '#e0233d', [0, -ROPE, 0], { finish: 'lack', detail: 18 }],
  ['ring', [R.bobRadius * 1.9, 0.24], '#ffffff', [0, -ROPE, 0], { detail: 28 }],
  ['cyl', [0.3, 0.3, 0.24], '#ffd43b', [0, -ROPE + R.bobRadius, 0], { finish: 'metall' }],
];
const LAMP: readonly PropPart[] = [
  ['ball', [0.62], '#ffe14d', [0, 0, 0], { emissive: 1, detail: 12 }],
];
/** Landefleck der Boje auf dem Steg: Hier ist sie gerade. */
const SPOT: readonly PropPart[] = [
  ['disc', [R.bobRadius * 2], '#2b1408', [0, 0.02, 0], { alpha: 0.45, detail: 28 }],
];

interface PendulumView {
  readonly arm: TransformNode;
  readonly lamp: TransformNode;
  readonly spot: TransformNode;
}

class PendelParade extends KitMinigame<PendelLogic, PendelEvent> {
  private views: PendulumView[] = [];
  /** Wo die Figur im Wasser liegt. */
  private readonly wet = new Map<Slot, number>();

  constructor() {
    super(INFO, 'pendel', PendelLogic, PendelBot);
  }

  protected async build(stage: MinigameStage, _logic: PendelLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', ARENA, {
      position: { x: 0, y: 10.4, z: -13.4 },
      target: { x: 0, y: 1.3, z: 0.4 },
    });
    await buildArena(stage, ARENA, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('steg'), PIER, 'steg', 0);
    for (const [key, x] of R.pendulums.entries()) {
      await stage.pace();
      this.views.push({
        arm: buildProp(stage, 'pendel', PENDULUM, key, { x, y: PIVOT_Y }),
        lamp: buildProp(stage, 'pendellampe', LAMP, key, { x, y: PIVOT_Y + 0.5, hidden: true }),
        spot: buildProp(stage, 'pendelfleck', SPOT, key, { x, y: DECK }),
      });
    }
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.36 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PendelLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x);
    return null;
  }

  protected override status(slot: Slot, logic: PendelLogic) {
    const who = logic.crosser(slot);
    if (!who) return undefined;
    return logic.isOut(who) ? 'platsch!' : who.goal === 1 ? 'nach rechts' : 'nach links';
  }

  protected override banner(logic: PendelLogic) {
    return logic.clock.finale ? 'Alle Pendel schneller!' : undefined;
  }

  protected onEvent(event: PendelEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'warn': {
        fx.sound('tick', { pitch: 1.4 });
        return;
      }
      case 'pass': {
        fx.sound('pop', { volume: 0.35, pitch: 1 + event.who.passed * 0.1 });
        return;
      }
      case 'bank': {
        fx.sound('score');
        fx.burst('confetti', { x: event.who.x, y: 1.8, z: event.who.z });
        return;
      }
      case 'splash': {
        this.wet.set(event.who.slot, event.x);
        fx.sound('splash');
        fx.burst('splash', { x: event.x, y: 0.6, z: event.who.z - 2 }, WATER);
        fx.shake(0.2);
      }
    }
  }

  protected sync(dt: number, logic: PendelLogic): void {
    for (const pendulum of logic.pendulums) this.syncPendulum(pendulum, logic.clock.time);
    for (const who of logic.crossers) this.syncCrosser(who, logic, dt);
  }

  private syncPendulum({ index, phase, next }: Pendulum, now: number): void {
    const view = this.views[index];
    if (!view) return;
    const z = bobZ(phase);
    view.arm.rotation.x = -Math.asin(z / ROPE);
    view.lamp.setEnabled(next !== null && !this.over && now % 0.3 < 0.18);
    view.spot.position.z = z;
    // Über dem Wasser liegt der Fleck tiefer.
    view.spot.position.y = Math.abs(z) < 1.6 ? DECK : 0.06;
  }

  private syncCrosser(who: Crosser, logic: PendelLogic, dt: number): void {
    const figure = this.figures.get(who.slot);
    const out = logic.isOut(who) && !this.over;
    if (out) {
      // Planscht vor dem Steg, damit alle es sehen.
      const bob = Math.sin(logic.clock.time * 7) * 0.08;
      figure?.place(this.wet.get(who.slot) ?? who.x, -2.4 + who.z * 0.4, Math.PI, -0.75 + bob);
    } else figure?.place(who.x, who.z, (who.facing * Math.PI) / 2, DECK);
    figure?.show({ stunned: out, moving: isLaneMoving(who) }, dt, this.over);
  }
}

export const pendelParade: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PendelParade(),
};
