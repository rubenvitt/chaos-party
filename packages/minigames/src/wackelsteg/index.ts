/**
 * Wackelsteg (MG-212) – Ansicht: vier Stege ragen vom Ufer in den Teich und wippen mit ihrer Last.
 * Taucht das rote Ende ins Wasser, bricht er. Die Ente kündigt sich mit ihrem Schatten an.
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
import { StegBot } from './bot.ts';
import { WACKELSTEG_INFO as INFO } from './info.ts';
import { STEG_RULES as R, StegLogic, type Jetty, type StegEvent } from './logic.ts';

const POND = arenaLayout({ form: 'eckig', halfX: 7.4, halfZ: 3.6 });
const LANE = 3.6;
const LENGTH = 4.2;
const HINGE = { y: 1.5, z: 2 } as const;
/** So weit neigt sich der Steg beim größten Durchhang (Radiant). */
const TILT = 0.3;
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const WATER: readonly PropPart[] = [
  ['box', [15.6, 0.08, 5], '#2f8fd0', [0, 0.06, -1.3], { finish: 'glanz' }],
  ['box', [15.6, HINGE.y, 1.7], '#6bb64e', [0, HINGE.y / 2, 2.9], MATT],
];
/** Steg mit Angel am Ufer (Ursprung), er ragt nach vorn. */
const PIER: readonly PropPart[] = [
  ...[0, 1, 2, 3, 4, 5].map((n): PropPart => {
    const color = n % 2 ? '#a8784a' : '#c0905c';
    return ['box', [2.2, 0.14, LENGTH / 6 - 0.05], color, [0, 0, -(n + 0.5) * (LENGTH / 6)], MATT];
  }),
  ['box', [2.3, 0.2, 0.16], '#ff3b30', [0, 0.02, -LENGTH], LACK],
  ['box', [0.14, 0.12, LENGTH], '#7a5230', [-0.9, -0.12, -LENGTH / 2], MATT],
  ['box', [0.14, 0.12, LENGTH], '#7a5230', [0.9, -0.12, -LENGTH / 2], MATT],
];
const STUB: readonly PropPart[] = [
  ['box', [2.2, 0.14, 0.9], '#a8784a', [0, 0, -0.45], MATT],
  ['box', [0.5, 0.1, 0.5], '#c0905c', [-0.6, -0.04, -1.05], { ...MATT, rot: [0, 0.7] }],
];
const WRECK: readonly PropPart[] = [
  ['box', [2.1, 0.14, 1.4], '#a8784a', [0, 0, 0], { ...MATT, rot: [0, 0, 0.18] }],
  ['box', [0.9, 0.12, 0.9], '#c0905c', [0.7, 0.02, 1.1], { ...MATT, rot: [0.2, 0.8] }],
];
const PUMPKIN: readonly PropPart[] = [-0.12, 0, 0.12].map((x): PropPart => {
  const size = x === 0 ? 0.52 : 0.44;
  return ['ball', [0.32, size, size], '#ff7a00', [x, size / 2, 0], { ...LACK, detail: 10 }];
});
const FLAG: readonly PropPart[] = [
  ['cyl', [0.1, 0.1, 1.5], '#ffffff', [0, 0.75, 0], { ...MATT, detail: 8 }],
  ['box', [0.7, 0.4, 0.06], SLOT_COLOR, [0.38, 1.25, 0], LACK],
];
const DUCK: readonly PropPart[] = [
  ['ball', [1, 0.8, 1.2], '#ffd43b', [0, 0.45, 0], LACK],
  ['ball', [0.66], '#ffd43b', [0, 1.05, -0.4], LACK],
  ['cyl', [0, 0.3, 0.34], '#ff7a00', [0, 1, -0.82], { ...LACK, rot: [-Math.PI / 2], detail: 4 }],
  ['ball', [0.12], '#1d1410', [-0.2, 1.18, -0.66], LACK],
  ['ball', [0.12], '#1d1410', [0.2, 1.18, -0.66], LACK],
  ['ball', [0.7, 0.14, 0.5], '#f0b429', [-0.7, 0.55, 0], LACK],
  ['ball', [0.7, 0.14, 0.5], '#f0b429', [0.7, 0.55, 0], LACK],
];
const SHADOW: readonly PropPart[] = [
  ['disc', [1.5], '#10263a', [0, 0, 0], { alpha: 0.45, detail: 20 }],
];
/** Reifebalken vor dem Steg: voll = Ernte. */
const RIPE: readonly PropPart[] = [
  ['box', [2, 0.16, 0.16], '#7be04a', [0, 0, 0], { ...LACK, emissive: 0.5 }],
];

interface Dock extends Record<'pier' | 'stub' | 'wreck' | 'ripe', TransformNode> {
  readonly x: number;
}

class Wackelsteg extends KitMinigame<StegLogic, StegEvent> {
  private readonly docks = new Map<Slot, Dock>();
  private pumpkins: NodePool<TransformNode> | null = null;
  private duck: TransformNode | null = null;
  private shadow: TransformNode | null = null;

  constructor() {
    super(INFO, 'steg', StegLogic, StegBot);
  }

  protected async build(stage: MinigameStage, _logic: StegLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', POND, { zoom: 0.72, targetY: 1.7 });
    await buildArena(stage, POND, { ort: 'teich', kulisse: true });
    buildProp(stage, 'teichwasser', WATER, 0);
    const count = ctx.players.length;
    this.pumpkins = await mergedPool(stage, 'kuerbis', PUMPKIN, count * 10);
    this.duck = buildProp(stage, 'ente', DUCK, 0, { hidden: true });
    this.shadow = buildProp(stage, 'entenschatten', SHADOW, 0, { hidden: true });
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const x = (index - (count - 1) / 2) * LANE;
      const at = { x, y: HINGE.y, z: HINGE.z };
      this.docks.set(slot, {
        x,
        pier: buildProp(stage, 'wackelsteg', PIER, slot, at),
        stub: buildProp(stage, 'stegstumpf', STUB, slot, { ...at, hidden: true }),
        wreck: buildProp(stage, 'treibholz', WRECK, slot, { x, y: 0.1, z: -1.2, hidden: true }),
        ripe: buildProp(stage, 'reifebalken', RIPE, slot, { x, y: 0.35, z: -2.9, hidden: true }),
      });
      buildProp(stage, 'stegfahne', FLAG, slot, { x: x - 1.45, y: HINGE.y, z: 2.3, slotColor });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: StegLogic): StegEvent | null {
    return input.type === 'press' && input.button === 'a' ? logic.add(slot) : null;
  }

  protected override status(slot: Slot, logic: StegLogic) {
    const jetty = logic.jetty(slot);
    if (!jetty) return undefined;
    if (jetty.brokenUntil > 0) return 'Steg kaputt';
    return jetty.pumpkins > 0 ? `trägt ${jetty.pumpkins}` : undefined;
  }

  protected override banner({ duck, clock }: StegLogic) {
    if (duck && !duck.landed) return 'Da kommt die Ente!';
    return clock.finale ? 'Endspurt, Ernte zählt doppelt!' : undefined;
  }

  protected onEvent(event: StegEvent, fx: Sdk.MinigameFx): void {
    if (!('jetty' in event)) {
      const landed = event.type === 'duck';
      fx.sound(landed ? 'bump' : 'whoosh', { volume: 0.6, pitch: landed ? 0.7 : 1.4 });
      return;
    }
    const { jetty } = event;
    const at = { x: this.docks.get(jetty.slot)?.x ?? 0, y: 1.4, z: 0 };
    const color = this.figures.get(jetty.slot)?.player.color;
    switch (event.type) {
      case 'pumpkin': {
        fx.sound('pop', { volume: 0.4, pitch: 1.2 - jetty.pumpkins * 0.05 });
        return;
      }
      case 'harvest': {
        fx.sound(event.n >= 6 ? 'score' : 'coin', { volume: 0.6 });
        fx.burst('sparkle', at, color);
        return;
      }
      case 'break': {
        fx.sound('splash', { volume: 0.9 });
        fx.burst('splash', { ...at, y: 0.5 });
        fx.shake(0.2);
        return;
      }
      case 'whole': {
        fx.sound('tick', { volume: 0.4 });
      }
    }
  }

  protected sync(dt: number, logic: StegLogic): void {
    this.pumpkins?.releaseAll();
    for (const jetty of logic.jetties) this.syncJetty(jetty, logic, dt);
    this.syncDuck(logic);
  }

  private syncJetty(jetty: Jetty, logic: StegLogic, dt: number): void {
    const dock = this.docks.get(jetty.slot);
    if (!dock) return;
    const now = logic.clock.time;
    const broken = jetty.brokenUntil > 0;
    const angle = this.angleOf(jetty);
    dock.pier.setEnabled(!broken);
    dock.pier.rotation.x = -angle;
    dock.stub.setEnabled(broken);
    dock.wreck.setEnabled(broken);
    dock.wreck.position.y = 0.12 + Math.sin(now * 3 + dock.x) * 0.05;
    const ripe = logic.ripe(jetty);
    dock.ripe.setEnabled(ripe > 0);
    dock.ripe.scaling.x = Math.max(0.01, ripe);
    // Kürbisse in Zweierreihen, vom Ende des Stegs her.
    for (let n = 0; n < jetty.pumpkins; n++) {
      const row = Math.floor(n / 3) % 4;
      const layer = Math.floor(n / 12);
      const reach = LENGTH - 0.55 - row * 0.85;
      const node = this.pumpkins?.acquire(jetty.slot * 40 + n);
      const y = HINGE.y - Math.sin(angle) * reach + 0.08 + layer * 0.5;
      node?.position.set(dock.x + ((n % 3) - 1) * 0.72, y, HINGE.z - Math.cos(angle) * reach);
      if (node) node.rotation.x = -angle;
    }
    const figure = this.figures.get(jetty.slot);
    figure?.place(dock.x + 0.2, 2.7, Math.PI, HINGE.y);
    const busy = now < jetty.lastAt + 0.25 && jetty.pumpkins > 0;
    figure?.show({ stunned: broken, dashing: busy, moving: false }, dt, this.over);
  }

  private angleOf({ dip }: Jetty): number {
    return Math.max(-0.12, Math.min(1.1, dip / R.limit)) * TILT;
  }

  private syncDuck(logic: StegLogic): void {
    const { duck } = logic;
    this.duck?.setEnabled(duck !== null);
    this.shadow?.setEnabled(duck !== null && !duck.landed);
    const jetty = duck ? logic.jetty(duck.to) : undefined;
    if (!duck || !jetty) return;
    const x = this.docks.get(duck.to)?.x ?? 0;
    const now = logic.clock.time;
    const away = Math.max(0, duck.landsAt - now) / R.duckWarnS;
    const leaving = Math.max(0, now - duck.landsAt - R.duckStayS + 0.4) * 6;
    const seat = HINGE.y - Math.sin(this.angleOf(jetty)) * 1.2;
    const y = (jetty.brokenUntil > 0 ? 0.1 : seat + 0.1) + away * 4.5 + leaving;
    this.duck?.position.set(x + away * 3, y, HINGE.z - 1.2);
    if (this.duck) this.duck.rotation.z = away > 0 ? Math.sin(now * 18) * 0.2 : 0;
    this.shadow?.position.set(x, HINGE.y + 0.12, HINGE.z - 1.2);
    this.shadow?.scaling.setAll(1.3 - away * 0.7);
  }
}

export const wackelsteg: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Wackelsteg(),
};
