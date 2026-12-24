/**
 * Ballon-Ballast (MG-105) – Ansicht: Ballons pendeln von der Seite gesehen über den Teich. Ein gelber
 * Strich zeigt beim Grollen, wie tief die Wolke gleich sackt.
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
import { BallonBot } from './bot.ts';
import { BALLON_BALLAST_INFO as INFO } from './info.ts';
import { BALLON_RULES as R, BallonLogic, type BallonEvent, type Balloon } from './logic.ts';

const MEADOW = arenaLayout({ form: 'eckig', halfX: 7.6, halfZ: 1.3 });
/** Welt je Höheneinheit; der Korb steht am Boden auf `FLOOR`. */
const SCALE = 0.56;
const FLOOR = 0.2;
const FIGURE = 0.5;
const MATT = { finish: 'matt', detail: 18 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;

/** Die Wiese liegt rechts von der Punkteliste. */
const xOf = (x: number) => 1.7 + x * 0.82;
const yOf = (h: number) => FLOOR + h * SCALE;

/** Hülle und Korb; Ursprung ist der Korbboden. */
const BALLOON: readonly PropPart[] = [
  ['ball', [1.9, 1.9, 1.9], SLOT_COLOR, [0, 2.75, 0.1], LACK],
  ['cyl', [1.1, 0.5, 0.6], SLOT_COLOR, [0, 1.85, 0.1], LACK],
  ['ring', [1.86, 0.12], '#ffffff', [0, 2.75, 0.1], LACK],
  ['box', [0.05, 0.9, 0.05], '#8a5a3c', [-0.42, 1.1, 0], MATT],
  ['box', [0.05, 0.9, 0.05], '#8a5a3c', [0.42, 1.1, 0], MATT],
  ['box', [1.05, 0.55, 0.12], '#c98b4f', [0, 0.28, -0.42], MATT],
  ['box', [1.05, 0.12, 0.95], '#a8784a', [0, 0.06, 0], MATT],
];
const RAG: readonly PropPart[] = [
  ['ball', [1.3, 0.5, 0.8], SLOT_COLOR, [0, 1.75, 0], LACK],
  ['box', [1.05, 0.55, 0.12], '#c98b4f', [0, 0.28, -0.42], MATT],
  ['box', [1.05, 0.12, 0.95], '#a8784a', [0, 0.06, 0], MATT],
];
const SACK: readonly PropPart[] = [
  ['ball', [0.36, 0.44, 0.36], '#e0c48a', [0, 0, 0], { ...MATT, detail: 10 }],
  ['cyl', [0.16, 0.1, 0.14], '#e0c48a', [0, 0.24, 0], { ...MATT, detail: 10 }],
];
const CLOUD: readonly PropPart[] = [-7.5, -5.6, -3.6, -1.7, 0.3, 2.2, 4.2, 6, 7.8].map(
  (x, n): PropPart => {
    const size = 2.5 + (n % 3) * 0.45;
    return [
      'ball',
      [size * 1.25, size, 1.9],
      n % 2 ? '#59627a' : '#6b7590',
      [x, size / 2, 0.4],
      MATT,
    ];
  },
);
const BOLT: readonly PropPart[] = [-5, 0, 5].flatMap((x): PropPart[] =>
  // Zacken: schräg, kurz zurück, wieder schräg.
  [
    [0.12, -0.45, 0.95, -0.35],
    [0.1, -0.95, 0.5, 1.25],
    [0.05, -1.45, 0.95, -0.35],
  ].map(([dx = 0, y = 0, long = 0, turn = 0]): PropPart => {
    return [
      'box',
      [0.2, long, 0.12],
      '#ffe14d',
      [x + dx, y, -0.6],
      { emissive: 0.9, rot: [0, 0, turn] },
    ];
  }),
);
const LINE: readonly PropPart[] = Array.from({ length: 13 }, (_, n): PropPart => {
  return ['box', [0.7, 0.1, 0.06], '#ffe14d', [(n - 6) * 1.3, 0, 0.6], { emissive: 0.8 }];
});
const STAR: readonly PropPart[] = [
  ['cyl', [0.4, 0.4, 0.1], '#ffe14d', [0, 0, 0], { detail: 5, rot: [Math.PI / 2], emissive: 0.6 }],
];

interface Craft extends Record<'whole' | 'rag', TransformNode> {
  readonly sacks: readonly TransformNode[];
}

class BallonBallast extends KitMinigame<BallonLogic, BallonEvent> {
  private readonly crafts = new Map<Slot, Craft>();
  private bags: NodePool<TransformNode> | null = null;
  private stars: NodePool<TransformNode> | null = null;
  private readonly sky = new Map<string, TransformNode>();

  constructor() {
    super(INFO, 'ballon', BallonLogic, BallonBot);
  }

  protected async build(stage: MinigameStage, _logic: BallonLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', MEADOW, { zoom: 0.84, targetY: 4.2 });
    await buildArena(stage, MEADOW, { ort: 'teich', kulisse: true });
    this.sky.set('wolke', buildProp(stage, 'gewitterwolke', CLOUD, 0));
    this.sky.set('blitz', buildProp(stage, 'blitz', BOLT, 0, { hidden: true }));
    this.sky.set('strich', buildProp(stage, 'warnstrich', LINE, 0, { hidden: true }));
    this.bags = await mergedPool(stage, 'sandsack', SACK, 8);
    this.stars = await mergedPool(stage, 'stern', STAR, 12);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const whole = buildProp(stage, 'ballon', BALLOON, slot, { slotColor });
      const sacks = Array.from({ length: R.bags }, (_, n) => {
        const spot = { x: (n - 2) * 0.27, y: 0.08, z: -0.62, scale: 0.62, parent: whole };
        return buildProp(stage, 'korbsack', SACK, `${slot}-${n}`, spot);
      });
      const rag = buildProp(stage, 'ballonfetzen', RAG, slot, { slotColor, hidden: true });
      this.crafts.set(slot, { whole, rag, sacks });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 2.75 });
      figure.root.scaling.scaleInPlace(FIGURE);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: BallonLogic): BallonEvent | null {
    if (input.type !== 'press') return null;
    return input.button === 'a' ? logic.drop(slot) : logic.land(slot);
  }

  protected override status(slot: Slot, logic: BallonLogic) {
    const pot = logic.bank.pot(slot);
    return pot > 0 ? `+${pot} im Korb` : undefined;
  }

  protected override banner(logic: BallonLogic) {
    if (logic.sack && logic.clock.time < logic.sack.at) return 'Die Wolke sackt gleich ab!';
    return logic.clock.finale ? 'Endspurt, Sterne doppelt!' : undefined;
  }

  protected onEvent(event: BallonEvent, fx: Sdk.MinigameFx): void {
    if (!('balloon' in event) && !('bag' in event)) {
      fx.sound(event.type === 'warn' ? 'buzz' : 'whoosh', { volume: 0.6, pitch: 0.5 });
      return;
    }
    if ('bag' in event) {
      fx.sound('bump', { volume: 0.3 });
      fx.burst('dust', { x: xOf(event.bag.x), y: 0.3, z: 0 }, '#e0c48a');
      return;
    }
    const { balloon } = event;
    const at = { x: xOf(balloon.x), y: yOf(balloon.h) + 1, z: -0.4 };
    const color = this.figures.get(balloon.slot)?.player.color;
    switch (event.type) {
      case 'drop': {
        fx.sound('pop', { volume: 0.4, pitch: 0.8 });
        return;
      }
      case 'sink': {
        fx.sound('whoosh', { volume: 0.4, pitch: 0.8 });
        return;
      }
      case 'landed': {
        if (event.amount === 0) return;
        fx.sound('coin', { volume: 0.7 });
        fx.burst('sparkle', at, color);
        return;
      }
      case 'zap': {
        fx.sound('hit', { volume: 0.8, pitch: 0.6 });
        fx.burst('impact', { ...at, y: at.y + 1.6 }, '#ffe14d');
        fx.shake(0.2);
        return;
      }
      case 'hit': {
        fx.sound('hit', { volume: 0.6 });
        fx.burst('dust', { ...at, y: at.y + 2 }, '#e0c48a');
        return;
      }
      case 'start': {
        return;
      }
    }
  }

  protected sync(dt: number, logic: BallonLogic): void {
    const now = logic.clock.time;
    const { sack } = logic;
    const warned = sack !== null && now < sack.at;
    // Die Hülle ist hoch: Die Wolke hängt so, dass sich beide genau bei `h = cloud` berühren.
    const under = yOf(logic.cloud) + 3.4;
    const cloud = this.sky.get('wolke');
    cloud?.position.set(
      Math.sin(now * 0.5) * 0.4 + (warned ? Math.sin(now * 40) * 0.06 : 0),
      under,
      0,
    );
    const bolt = this.sky.get('blitz');
    bolt?.setEnabled(sack !== null && Math.sin(now * 23) > -0.2);
    bolt?.position.set(0, under, 0);
    const line = this.sky.get('strich');
    line?.setEnabled(warned);
    if (sack) line?.position.set(0, yOf(sack.low) + 3.4, 0);
    this.bags?.releaseAll();
    for (const bag of logic.bags)
      this.bags?.acquire(bag.id).position.set(xOf(bag.x), yOf(bag.h), -0.3);
    this.stars?.releaseAll();
    for (const balloon of logic.balloons) this.syncOne(balloon, logic, now, dt);
  }

  private syncOne(balloon: Balloon, logic: BallonLogic, now: number, dt: number): void {
    const craft = this.crafts.get(balloon.slot);
    if (!craft) return;
    const { h, state } = balloon;
    const x = xOf(balloon.x);
    const popped = state === 'geplatzt';
    const y = yOf(h);
    const tilt = Math.sin(now * 1.7 + balloon.phase) * 0.05 + (now < balloon.hitUntil ? 0.3 : 0);
    for (const node of [craft.whole, craft.rag]) {
      node.position.set(x, y, 0);
      node.rotation.z = tilt;
    }
    craft.whole.setEnabled(!popped);
    craft.rag.setEnabled(popped);
    for (const [n, sack] of craft.sacks.entries()) sack.setEnabled(n < balloon.bags);
    // Je höher, desto mehr Sterne fliegen vorbei.
    const count = state === 'flug' ? Math.min(3, Math.floor(logic.rateAt(h) / 2.2)) : 0;
    for (let n = 0; n < count; n++) {
      const phase = (now * 1.4 + n / 3 + balloon.phase) % 1;
      const star = this.stars?.acquire(balloon.slot * 10 + n);
      star?.position.set(x + (n - 1) * 0.7, y + 2.6 - phase * 2, -1);
      star?.scaling.setAll(1.1 - phase * 0.6);
    }
    const figure = this.figures.get(balloon.slot);
    figure?.place(x, 0.02, Math.PI, y + 0.12);
    figure?.badge.position.set(x, y + 2.75, -1.05);
    figure?.show({ stunned: popped, moving: false }, dt, this.over);
  }
}

export const ballonBallast: Sdk.MinigameModule = {
  info: INFO,
  create: () => new BallonBallast(),
};
