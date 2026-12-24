/**
 * Wasserbomben-Füllen (MG-059) – Ansicht: Planschbecken von oben, Enten schwimmen im Kreis. Vor
 * jeder Figur zeigt ein Ring, wo der Ballon landet und wie weit er bei dieser Füllung spritzt.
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
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { BombenBot } from './bot.ts';
import { WASSERBOMBEN_INFO as INFO } from './info.ts';
import { BOMBEN_RULES as R, BombenLogic, type BombenEvent, type Filler } from './logic.ts';

const LAWN = arenaLayout({ form: 'rund', radius: 5.4 });
const POOL = R.ring + 1;
/** Platz der Figuren am Beckenrand. */
const EDGE = POOL + 0.75;
const WATER = '#3fb7f0';
const YELLOW = '#ffd21f';
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const BASIN: readonly PropPart[] = [
  ['cyl', [POOL * 2, POOL * 2, 0.3], WATER, [0, 0.15, 0], { ...LACK, detail: 40 }],
  ['ring', [POOL * 2, 0.5], '#ff6b9d', [0, 0.3, 0], { ...LACK, detail: 40 }],
  ['ring', [POOL * 2, 0.42], '#ffffff', [0, 0.52, 0], { ...LACK, detail: 40 }],
  ['cyl', [2.6, 3, 0.5], '#8fd16a', [0, 0.35, 0], { ...MATT, detail: 24 }],
  ['ball', [1.4, 1, 1.4], '#4fb84a', [0, 0.9, 0], MATT],
];
const duck = (body: string, beak: string): readonly PropPart[] => [
  ['ball', [0.8, 0.55, 1.05], body, [0, 0.2, 0], LACK],
  ['ball', [0.56], body, [0, 0.62, 0.36], LACK],
  ['cyl', [0.06, 0.26, 0.3], beak, [0, 0.58, 0.74], { ...LACK, rot: [1.57] }],
  ['ball', [0.12], '#2b2426', [-0.18, 0.76, 0.52], LACK],
  ['ball', [0.12], '#2b2426', [0.18, 0.76, 0.52], LACK],
];
const CROWN: readonly PropPart[] = [
  ['cyl', [0.62, 0.42, 0.34], '#ff9f1c', [0, 1, 0.34], { ...LACK, detail: 6, emissive: 0.5 }],
];
const RUBBER: readonly PropPart[] = [
  ['ball', [1, 1.1, 1], SLOT_COLOR, [0, 0, 0], LACK],
  ['ball', [0.24, 0.3, 0.12], '#ffffff', [-0.22, 0.25, -0.42], { ...LACK, emissive: 0.4 }],
  ['cyl', [0.1, 0.26, 0.2], SLOT_COLOR, [0, 0.6, 0], LACK],
];
const FLYING: readonly PropPart[] = [
  ['ball', [1, 1.1, 1], '#bdeaff', [0, 0, 0], { ...LACK, emissive: 0.2 }],
];
const AIM: readonly PropPart[] = [
  ['ring', [2, 0.12], SLOT_COLOR, [0, 0, 0], { ...LACK, detail: 28, emissive: 0.4 }],
  ['disc', [0.3], SLOT_COLOR, [0, 0.01, 0], { detail: 12, emissive: 0.4 }],
];

type Kit = Record<'balloon' | 'aim', TransformNode>;

class Wasserbomben extends KitMinigame<BombenLogic, BombenEvent> {
  private ducks: TransformNode[] = [];
  private bombs: NodePool<TransformNode> | null = null;
  private readonly kits = new Map<Slot, Kit>();

  constructor() {
    super(INFO, 'bomben', BombenLogic, BombenBot);
  }

  protected async build(stage: MinigameStage, logic: BombenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', LAWN, { zoom: 0.82 });
    await buildArena(stage, LAWN, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('planschbecken'), BASIN, 'planschbecken', 0);
    this.ducks = logic.ducks.map(({ id, golden }) => {
      const parts = golden ? duck('#ffb300', '#e0233d') : duck(YELLOW, '#ff7a1f');
      const role = golden ? 'goldente' : 'ente';
      return buildProp(stage, role, golden ? [...parts, ...CROWN] : parts, id);
    });
    this.bombs = await propPool(stage, 'wurfballon', FLYING, ctx.players.length * 2);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const angle = logic.filler(slot)?.angle ?? 0;
      await stage.pace();
      this.kits.set(slot, {
        balloon: buildProp(stage, 'wasserballon', RUBBER, slot, { slotColor, hidden: true }),
        aim: buildProp(stage, 'zielring', AIM, slot, { ...at(angle, R.ring, 0.36), slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BombenLogic) {
    if (input.type === 'press' && input.button === 'a') return logic.fill(slot);
    return input.type === 'release' && input.button === 'a' ? logic.release(slot) : null;
  }

  protected override status(slot: Slot, logic: BombenLogic) {
    const me = logic.filler(slot);
    if (!me) return undefined;
    if (logic.clock.time < me.wetUntil) return 'pitschnass!';
    const size = logic.size(me);
    if (size >= R.shakeFrom) return 'zittert …';
    return size > 0 ? `Wurf +${String(1 + Math.floor(size * R.pointsPerSize))}` : undefined;
  }

  protected override banner(logic: BombenLogic) {
    return logic.turning ? 'Gleich andersherum!' : undefined;
  }

  protected onEvent(event: BombenEvent, fx: Sdk.MinigameFx, logic: BombenLogic): void {
    const angle = logic.filler(event.slot ?? 1)?.angle ?? 0;
    const target = at(angle, R.ring, 0.6);
    switch (event.type) {
      case 'throw': {
        fx.sound('whoosh', { volume: 0.4, pitch: 1.5 - (event.size ?? 0) * 0.7 });
        return;
      }
      case 'pfft': {
        fx.sound('tick', { volume: 0.3, pitch: 0.6 });
        return;
      }
      case 'burst': {
        fx.sound('splash');
        fx.sound('pop');
        fx.burst('splash', at(angle, EDGE, 1.4), WATER);
        return;
      }
      case 'splash': {
        fx.sound('splash', { volume: 0.3 + (event.size ?? 0) * 0.4 });
        fx.burst('splash', target, '#ffffff');
        return;
      }
      case 'hit': {
        const golden = event.duck?.golden === true;
        fx.sound(golden ? 'coin' : 'score');
        if (golden) fx.burst('stars', target);
        else fx.burst('sparkle', target);
        return;
      }
      case 'turn': {
        fx.sound('buzz', { volume: 0.3, pitch: 1.6 });
      }
    }
  }

  protected sync(dt: number, logic: BombenLogic): void {
    const now = logic.clock.time;
    for (const duck of logic.ducks) {
      const node = this.ducks[duck.id];
      if (!node) continue;
      // Getroffene Enten tauchen ab und kommen kurz vor Schluss wieder hoch.
      const under = Math.max(0, Math.min(1, (duck.diveUntil - now) * 4));
      const spot = at(duck.angle, R.ring, 0.34 - under * 1.1);
      // Vor der Umkehr schütteln sie sich.
      const shake = logic.turning ? Math.sin(now * 30) * 0.3 : 0;
      node.position.set(spot.x, spot.y + Math.sin(now * 4 + duck.id) * 0.04, spot.z);
      node.rotation.y = -duck.angle + (logic.swim > 0 ? 0 : Math.PI) + shake;
      node.setEnabled(under < 1);
    }
    const live = new Set<number>();
    for (const bomb of logic.bombs) {
      live.add(bomb.id);
      const node = this.bombs?.acquire(bomb.id);
      const angle = logic.filler(bomb.slot)?.angle ?? 0;
      const share = (now - bomb.thrownAt) / R.flightS;
      const arc = 1.5 + Math.sin(share * Math.PI) * 1.4 - share;
      const spot = at(angle, EDGE + (R.ring - EDGE) * share, arc);
      node?.position.set(spot.x, spot.y, spot.z);
      node?.scaling.setAll(0.35 + bomb.size * 0.65);
    }
    this.bombs?.retain(live);
    for (const me of logic.fillers) this.syncOne(me, logic, dt);
  }

  private syncOne(me: Filler, logic: BombenLogic, dt: number): void {
    const kit = this.kits.get(me.slot);
    const figure = this.figures.get(me.slot);
    if (!kit || !figure) return;
    const now = logic.clock.time;
    const size = logic.size(me);
    const shake = size >= R.shakeFrom ? Math.sin(now * 55) * 0.07 * (size / R.shakeFrom) ** 3 : 0;
    const hand = at(me.angle, EDGE - 0.35, 1.9 + size * 0.3);
    kit.balloon.setEnabled(size > 0 && !this.over);
    kit.balloon.position.set(hand.x + shake, hand.y, hand.z);
    kit.balloon.scaling.setAll(0.25 + size * 0.75);
    kit.aim.scaling.setAll(logic.reach(size) * R.ring);
    const spot = at(me.angle, EDGE, 0);
    figure.place(spot.x, spot.z, -me.angle - Math.PI / 2);
    figure.show({ stunned: now < me.wetUntil, dashing: size > 0, moving: false }, dt, this.over);
  }
}

/** Punkt auf einem Kreis um die Beckenmitte. */
function at(angle: number, radius: number, y: number): { x: number; y: number; z: number } {
  return { x: Math.cos(angle) * radius, y, z: Math.sin(angle) * radius };
}

export const wasserbomben: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Wasserbomben(),
};
