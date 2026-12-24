/**
 * Seerosen-Paare (MG-096) – Ansicht: ein Teich voller Knospen. Aufgegangene Rosen zeigen ihre Blüte
 * groß neben der Figur, jede Art mit eigener Farbe **und** eigener Form.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import type { NodePool } from '@chaos-party/minigame-kit/babylon';
import {
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  propPool,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RosenBot } from './bot.ts';
import { SEEROSEN_PAARE_INFO as INFO } from './info.ts';
import { ROSEN_RULES as R, RosenLogic, type Frogger, type RosenEvent } from './logic.ts';

const GAP = 2.2;
const POND = arenaLayout({
  form: 'eckig',
  halfX: (R.cols * GAP) / 2,
  halfZ: (R.rows * GAP) / 2,
});
const LACK = { finish: 'lack', detail: 14, emissive: 0.15 } as const;
const MATT = { finish: 'matt', detail: 18 } as const;
const UP = Math.PI / 2;
const FIGURE = 0.78;

const WATER: readonly PropPart[] = [
  ['box', [POND.area.halfX * 2 - 2.6, 0.06, POND.area.halfZ * 2 - 2.6], '#2f8fd0', [0, 0.02, 0]],
];
const PAD: readonly PropPart[] = [
  ['cyl', [1.95, 1.8, 0.12], '#4f9a3a', [0, 0.1, 0], MATT],
  ['cyl', [1.4, 1.4, 0.02], '#6bb64e', [0, 0.17, 0], MATT],
];
const BUD: readonly PropPart[] = [
  ['ball', [0.72, 0.66, 0.72], '#ff9fc4', [0.42, 0.42, 0.36], { finish: 'matt', detail: 10 }],
];
/** Blütenbild von vorn: Scheibe, Vieleck, Ring oder Kreuz, jede Art hat ihre eigene Form. */
const sign = (sides: number, color: string, turn = 0): PropPart => {
  return [
    'cyl',
    [1.1, 1.1, 0.16],
    color,
    [0, 0, 0],
    { ...LACK, detail: sides, rot: [UP, 0, turn] },
  ];
};
const dot = (color: string, size = 0.4, x = 0, y = 0): PropPart => {
  return ['cyl', [size, size, 0.2], color, [x, y, -0.02], { ...LACK, rot: [UP] }];
};
const bar = (color: string, turn: number): PropPart => {
  return ['box', [1.15, 0.34, 0.18], color, [0, 0, 0], { ...LACK, rot: [0, 0, turn] }];
};
const loop = (color: string, size = 0.95): PropPart => {
  return ['ring', [size, 0.24], color, [0, 0, 0], { ...LACK, detail: 24, rot: [UP] }];
};
const BLOOMS: readonly (readonly PropPart[])[] = [
  [sign(24, '#ffd43b'), dot('#7a4a24', 0.5)],
  [sign(3, '#e0233d'), dot('#ffffff')],
  [sign(4, '#1f6fd6'), dot('#ffffff')],
  [loop('#8a3ffc')],
  [bar('#ff7a00', 0.785), bar('#ff7a00', -0.785)],
  [sign(3, '#ffffff'), sign(3, '#ffffff', Math.PI), dot('#ff5fa2')],
  [bar('#00a88f', 0), bar('#00a88f', UP)],
  [sign(6, '#1d1410'), dot('#ffd43b', 0.6)],
  [
    dot('#ff5fa2', 0.62, -0.32, 0.18),
    dot('#ff5fa2', 0.62, 0.32, 0.18),
    dot('#ff5fa2', 0.62, 0, -0.34),
  ],
  [loop('#ffffff'), dot('#e0233d', 0.5)],
  [bar('#ffd43b', 0.4), dot('#1f6fd6', 0.4, 0, 0.45), dot('#1f6fd6', 0.4, 0, -0.45)],
  [sign(5, '#a6e22e'), dot('#1d1410'), dot('#1d1410', 0.16, 0, 0.36)],
];
const FROG: readonly PropPart[] = [
  ['ball', [0.95, 0.62, 0.95], '#57c23a', [0, 0.36, 0], LACK],
  ['ball', [0.34], '#57c23a', [-0.26, 0.72, -0.2], LACK],
  ['ball', [0.34], '#57c23a', [0.26, 0.72, -0.2], LACK],
  ['ball', [0.16], '#1d1410', [-0.26, 0.76, -0.34], LACK],
  ['ball', [0.16], '#1d1410', [0.26, 0.76, -0.34], LACK],
];

const spot = (col: number, row: number) => ({
  x: (col - (R.cols - 1) / 2) * GAP,
  z: (row - (R.rows - 1) / 2) * GAP,
});

class SeerosenPaare extends KitMinigame<RosenLogic, RosenEvent> {
  private readonly pads: { pad: TransformNode; bud: TransformNode }[] = [];
  private readonly blooms: NodePool<TransformNode>[] = [];
  private frog: TransformNode | null = null;

  constructor() {
    super(INFO, 'rosen', RosenLogic, RosenBot);
  }

  protected async build(stage: MinigameStage, logic: RosenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', POND, { zoom: 0.78, targetY: 0.2 });
    await buildArena(stage, POND, { ort: 'teich', kulisse: true });
    buildParts(stage, stage.node('wasser'), WATER, 'wasser', 0);
    for (const { id } of logic.roses) {
      await stage.pace();
      const pad = buildProp(stage, 'seerose', PAD, id);
      this.pads.push({ pad, bud: buildProp(stage, 'knospe', BUD, id, { parent: pad }) });
    }
    for (const parts of BLOOMS) this.blooms.push(await propPool(stage, 'bluete', parts, 1));
    this.frog = buildProp(stage, 'frosch', FROG, 0);
    for (const player of ctx.players) {
      const figure = await SlotFigure.create(stage, player, { ringRadius: 0.5, badgeHeight: 1.8 });
      figure.root.scaling.scaleInPlace(FIGURE);
      this.figures.set(player.slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: RosenLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override banner(logic: RosenLogic) {
    return logic.swap ? 'Der Frosch tauscht!' : undefined;
  }

  protected onEvent(event: RosenEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'hop': {
        fx.sound('tick', { volume: 0.2 });
        return;
      }
      case 'bonk': {
        fx.sound('bump', { volume: 0.4 });
        return;
      }
      case 'open': {
        fx.sound('pop', { volume: 0.5, pitch: 0.8 + event.rose.kind * 0.06 });
        return;
      }
      case 'frog': {
        fx.sound('splash', { volume: 0.5 });
        return;
      }
      case 'pair': {
        fx.sound(event.from === null ? 'score' : 'cheer', { volume: 0.7 });
        const color = this.figures.get(event.who.slot)?.player.color;
        for (const { col, row } of event.roses) {
          fx.burst('confetti', { ...spot(col, row), y: 1 }, color);
        }
      }
    }
  }

  protected sync(dt: number, logic: RosenLogic): void {
    const now = logic.clock.time;
    // Nach einem Paar steht an derselben Stelle eine andere Art: jedes Mal neu verteilen.
    for (const pool of this.blooms) pool.releaseAll();
    for (const rose of logic.roses) {
      const view = this.pads[rose.id];
      const { col, row } = logic.place(rose);
      const { x, z } = spot(col, row);
      const grown = Math.min(1, Math.max(0, 1 - (rose.growUntil - now) / R.growS));
      const open = logic.isOpen(rose);
      view?.pad.position.set(x, Math.sin(now * 1.6 + rose.id) * 0.02, z);
      view?.bud.setEnabled(!open);
      view?.bud.scaling.setAll(Math.max(0.05, grown));
      if (!open) continue;
      const bloom = this.blooms[rose.kind]?.acquire(rose.id);
      bloom?.position.set(x + 0.42, 1.05, z + 0.6);
      if (bloom) bloom.rotation.x = 0.45;
    }
    this.syncFrog(logic, now);
    for (const who of logic.froggers) this.syncFigure(who, now, dt);
  }

  private syncFrog(logic: RosenLogic, now: number): void {
    const { swap } = logic;
    if (!this.frog) return;
    if (!swap) {
      // Zwischen den Streichen hockt er am Ufer.
      this.frog.position.set(-POND.area.halfX + 0.9, 0.2, 2.4);
      return;
    }
    const share = Math.min(1, (now - swap.at) / R.swapS);
    const { x, z } = spot(logic.place(swap.a).col, logic.place(swap.a).row);
    this.frog.position.set(x, 0.2 + Math.abs(Math.sin(share * Math.PI * 2)) * 1.3, z);
  }

  private syncFigure(who: Frogger, now: number, dt: number): void {
    const share = Math.min(1, Math.max(0, 1 - (who.landAt - now) / R.hopS));
    const from = spot(who.fromCol, who.fromRow);
    const to = spot(who.col, who.row);
    const figure = this.figures.get(who.slot);
    const air = share < 1;
    figure?.place(
      from.x + (to.x - from.x) * share - 0.36,
      from.z + (to.z - from.z) * share - 0.36,
      who.heading,
      0.17 + (air ? Math.sin(share * Math.PI) * 0.7 : 0),
    );
    figure?.show({ stunned: false, dashing: air, moving: false }, dt, this.over);
  }
}

export const seerosenPaare: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SeerosenPaare(),
};
