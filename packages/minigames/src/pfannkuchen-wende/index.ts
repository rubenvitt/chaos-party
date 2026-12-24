/**
 * Pfannkuchen-Wende (MG-015) – Ansicht: Riesenpfanne schräg von vorn. Sie kippt sichtbar in die
 * Richtung, in die alles rutscht. Holt sie aus, zieht sich ein Ring um den Pfannkuchen zusammen;
 * beim Wenden fliegt er hoch, dreht sich und landet woanders.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import {
  arenaLayout,
  hopHeight,
  isHopping,
  polar,
  walkerFigureState,
} from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { PfannenBot } from './bot.ts';
import { PFANNKUCHEN_WENDE_INFO as INFO } from './info.ts';
import { PFANNE_RULES as R, PfannenLogic, type Cook, type PfanneEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'rund', radius: R.panRadius + 1.4 });
/** Oberseite des Pfannenbodens und Dicke des Pfannkuchens. */
const PAN = 0.5;
const CAKE = 0.24;
/** Kippwinkel der Pfanne (Radiant) und Flug des Pfannkuchens beim Wenden. */
const LEAN = 0.07;
const FLIP_S = 0.49;
const FLIP_Y = 1.7;
const HOT = '#ff7a2f';
const MATT = { finish: 'matt', detail: 40 } as const;

const PAN_PARTS: readonly PropPart[] = [
  ['cyl', [R.panRadius * 2 + 1, R.panRadius * 2 + 0.2, 0.3], '#3b3f4a', [0, -0.15, 0], MATT],
  ['disc', [R.panRadius * 2 + 0.7], '#50545f', [0, 0.01, 0], { finish: 'glanz', detail: 40 }],
  ['ring', [R.panRadius * 2 + 1, 0.42], '#2b2e37', [0, 0.1, 0], { finish: 'metall', detail: 48 }],
  // Butterglanz am Boden: zeigt, dass es hier heiß ist.
  ...[0, 1, 2, 3, 4].map((n): PropPart => {
    const { x, z } = polar(n * 1.26 + 0.4, 4.1);
    return ['disc', [0.9 + (n % 3) * 0.3], HOT, [x, 0.03, z], { alpha: 0.35, detail: 20 }];
  }),
  ['box', [4.2, 0.34, 0.9], '#c23a30', [R.panRadius + 2.4, 0.05, 0], { finish: 'lack' }],
  ['cyl', [0.3, 0.3, 0.36], '#2b2e37', [R.panRadius + 4, 0.06, 0], { detail: 14 }],
];
/** Pfannkuchen mit Radius 1: helle Oberseite mit Bläschen, gebräunte Unterseite. */
const PANCAKE: readonly PropPart[] = [
  ['cyl', [2, 2, CAKE], '#e8b45c', [0, 0, 0], MATT],
  ['disc', [1.86], '#ffe3a1', [0, CAKE / 2 + 0.01, 0], { detail: 36 }],
  ['disc', [1.86], '#c07a2e', [0, -CAKE / 2 - 0.01, 0], { rot: [Math.PI], detail: 36 }],
  ...Array.from({ length: 9 }, (_, n): PropPart => {
    const { x, z } = polar(n * 2.4, 0.2 + (n / 9) * 0.6);
    const side = n % 2 === 0 ? 1 : -1;
    const at = [x, side * (CAKE / 2 + 0.02), z];
    const rot = side < 0 ? [Math.PI] : [];
    return ['disc', [0.16], side > 0 ? '#e0a648' : '#8f521a', at, { rot, detail: 12 }];
  }),
];
/** Taktring mit Radius 1, zieht sich beim Ausholen auf den Rand des Pfannkuchens zusammen. */
const TIMER: readonly PropPart[] = [
  ['ring', [2, 0.09], '#ffffff', [0, 0, 0], { emissive: 0.9, detail: 44 }],
];
const MARK: readonly PropPart[] = [
  ['ring', [2, 0.05], '#ffe14d', [0, 0, 0], { emissive: 0.8, detail: 44 }],
];

class PfannkuchenWende extends KitMinigame<PfannenLogic, PfanneEvent> {
  private parts: Record<'pan' | 'cake' | 'timer' | 'mark', TransformNode> | null = null;
  /** Aktuelle Neigung (gleitet der Kippung nach) und laufender Flug. */
  private lean = { x: 0, z: 0 };
  private flight: { readonly at: number; readonly x: number; readonly z: number } | null = null;
  private feintAt = -9;

  constructor() {
    super(INFO, 'pfanne', PfannenLogic, PfannenBot);
  }

  protected async build(stage: MinigameStage, _logic: PfannenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.93, targetY: 0.2 });
    await buildArena(stage, ARENA, { ort: 'kueche', kulisse: true });
    const pan = buildProp(stage, 'pfanne', PAN_PARTS, 0, { y: PAN });
    await stage.pace();
    this.parts = {
      pan,
      cake: buildProp(stage, 'pfannkuchen', PANCAKE, 0),
      timer: buildProp(stage, 'wendering', TIMER, 0, { hidden: true }),
      mark: buildProp(stage, 'wendemarke', MARK, 0, { hidden: true }),
    };
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: PfannenLogic): PfanneEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.hop(slot) : null;
  }

  protected override status(slot: Slot, logic: PfannenLogic) {
    const who = logic.cook(slot);
    if (!who) return undefined;
    if (logic.clock.time < who.stunUntil) return 'platt!';
    return logic.onCake(who, 0.1) ? undefined : 'heiße Füße!';
  }

  protected override banner(logic: PfannenLogic) {
    if (logic.phase === 'windup') return 'Achtung …';
    return logic.clock.finale ? 'Kleiner Pfannkuchen!' : undefined;
  }

  protected onEvent(event: PfanneEvent, fx: Sdk.MinigameFx, logic: PfannenLogic): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'windup': {
        fx.sound('tick', { pitch: 1.2 });
        return;
      }
      case 'feint': {
        this.feintAt = logic.clock.time;
        fx.sound('pop', { pitch: 0.6 });
        return;
      }
      case 'hop': {
        fx.sound('whoosh', { volume: 0.35, pitch: 1.4 });
        return;
      }
      case 'flip': {
        this.flight = { at: logic.clock.time, ...event.from };
        fx.sound('whoosh');
        fx.shake(0.2);
        return;
      }
      case 'landed': {
        const { who, points } = event;
        fx.sound('coin', { pitch: 0.7 + points * 0.15 });
        if (points === R.perfect.points) fx.burst('sparkle', { x: who.x, y: 2, z: who.z });
        return;
      }
      case 'squashed': {
        fx.sound('hit', { pitch: 0.7 });
        fx.burst('impact', { x: event.who.x, y: 1, z: event.who.z }, '#ffe3a1');
        return;
      }
      case 'hot': {
        fx.sound('lose', { volume: 0.4, pitch: 1.5 });
        fx.burst('smoke', { x: event.who.x, y: 0.8, z: event.who.z });
      }
    }
  }

  protected sync(dt: number, logic: PfannenLogic): void {
    const { parts, lean } = this;
    if (!parts) return;
    const now = logic.clock.time;
    const steep = logic.phase === 'tilt' && !this.over ? LEAN : 0;
    const ease = Math.min(1, dt * 7);
    lean.x += (logic.tilt.x * steep - lean.x) * ease;
    lean.z += (logic.tilt.z * steep - lean.z) * ease;
    // Beim Ausholen (und beim Antäuschen) geht die Pfanne sichtbar in die Knie.
    const wound = logic.phase === 'windup' ? 1 - (logic.phaseEnd - now) / R.windupS : 0;
    const bump = Math.max(0, 1 - (now - this.feintAt) / 0.25);
    const base = PAN - Math.min(1, wound * 1.6) * 0.28 + bump * 0.2;
    parts.pan.position.y = base;
    parts.pan.rotation.set(lean.z, 0, -lean.x);
    const floor = (x: number, z: number) => base - lean.x * x - lean.z * z;

    const { flight } = this;
    const cakeAt = logic.cake;
    const p = flight ? Math.min(1, (now - flight.at) / FLIP_S) : 1;
    const x = flight ? flight.x + (cakeAt.x - flight.x) * p : cakeAt.x;
    const z = flight ? flight.z + (cakeAt.z - flight.z) * p : cakeAt.z;
    const { cake, timer, mark } = parts;
    const rise = Math.sin(p * Math.PI) * FLIP_Y;
    cake.position.set(x, floor(x, z) + CAKE / 2 + 0.03 + rise, z);
    cake.rotation.set((logic.flips - 1 + p) * Math.PI + lean.z, 0, p < 1 ? 0 : -lean.x);
    cake.scaling.set(logic.cakeRadius, 1, logic.cakeRadius);
    const showing = logic.phase === 'windup' && !this.over;
    for (const ring of [timer, mark]) {
      ring.setEnabled(showing);
      ring.position.set(x, floor(x, z) + CAKE + 0.1, z);
    }
    mark.scaling.setAll(logic.cakeRadius);
    timer.scaling.setAll(logic.cakeRadius * (1 + (1 - wound) * 0.9));
    for (const who of logic.cooks) this.syncCook(who, logic, floor(who.x, who.z), rise, dt);
  }

  private syncCook(who: Cook, logic: PfannenLogic, floor: number, rise: number, dt: number): void {
    const now = logic.clock.time;
    const figure = this.figures.get(who.slot);
    const state = walkerFigureState(who, now);
    const flat = state.stunned && !this.over;
    // Wer mitspringt, wird vom fliegenden Pfannkuchen mit hochgetragen.
    const lift = hopHeight(who, now, R.hopHeight) + (isHopping(who, now) ? rise : 0);
    const y = floor + (logic.onCake(who) && !flat ? CAKE : 0) + lift;
    // Unter dem Pfannkuchen: platt gedrückt, schaut am Rand heraus.
    if (figure) figure.root.scaling.y = flat ? 0.35 : 1;
    figure?.place(who.x, who.z, who.heading, flat ? floor + CAKE : y);
    figure?.show(state, dt, this.over);
  }
}

export const pfannkuchenWende: Sdk.MinigameModule = {
  info: INFO,
  create: () => new PfannkuchenWende(),
};
