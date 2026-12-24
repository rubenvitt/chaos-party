/**
 * Schaumschläger (MG-056) – Ansicht: vier hohe Glasschüsseln auf dem Küchentisch. Der Schaum steigt
 * sichtbar bis zum Rand. Klingelt die Glocke, kommt gleich die Kelle und schöpft bei allen.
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
import { SchaumBot } from './bot.ts';
import { SCHAUMSCHLAEGER_INFO as INFO } from './info.ts';
import { SCHAUM_RULES as R, SchaumLogic, type Bowl, type SchaumEvent } from './logic.ts';

const LANE = 2.9;
const TABLE = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: LANE, length: 4 });
/** Höhe des Schaums im Glas bei 100 und wo das Glas steht. */
const TALL = 2.3;
const FRONT = -0.9;
const FOAM = '#fff3f8';
const PINK = '#ffb3cf';
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 20 } as const;
const STEEL = { finish: 'metall', detail: 12 } as const;

const GLASS: readonly PropPart[] = [
  ['cyl', [1.9, 1.5, TALL], '#cfefff', [0, TALL / 2 + 0.12, 0], { ...LACK, alpha: 0.28 }],
  ['ring', [1.9, 0.14], SLOT_COLOR, [0, TALL + 0.12, 0], LACK],
  ['cyl', [1.6, 1.7, 0.16], SLOT_COLOR, [0, 0.08, 0], LACK],
];
/** Marke im Glas: ab hier gibt es extra. */
const MARK: readonly PropPart[] = [
  ['box', [0.5, 0.09, 0.08], '#3ddc68', [0, 0, -0.96], { ...LACK, emissive: 0.5 }],
  [
    'cyl',
    [0, 0.3, 0.3],
    '#3ddc68',
    [-0.42, 0, -0.96],
    { ...LACK, emissive: 0.5, rot: [0, 0, -1.57] },
  ],
];
const FOAM_PARTS: readonly PropPart[] = [
  ['cyl', [1.56, 1.42, 1], '#ffdbe8', [0, 0.5, 0], { ...MATT, emissive: 0.15 }],
];
const HEAD: readonly PropPart[] = [
  ['ball', [1.5, 0.6, 1.45], FOAM, [0, 0, 0], { ...MATT, emissive: 0.15 }],
  ['ball', [0.7, 0.55, 0.7], PINK, [0.36, 0.16, -0.3], { ...MATT, emissive: 0.1 }],
  ['ball', [0.75, 0.6, 0.7], FOAM, [-0.36, 0.18, -0.2], { ...MATT, emissive: 0.15 }],
];
const WHISK: readonly PropPart[] = [
  ['cyl', [0.14, 0.14, 1], SLOT_COLOR, [0, 1.35, 0], LACK],
  ...[0, 1.05, 2.1].map((turn): PropPart => {
    const rot = [1.57, turn, 0];
    return ['ring', [0.62, 0.05], '#c9ced6', [0, 0.4, 0], { ...STEEL, rot, scale: [1, 1, 1.5] }];
  }),
];
const LADLE: readonly PropPart[] = [
  ['cyl', [0.9, 0.5, 0.4], '#c9ced6', [0, 0, 0], STEEL],
  ['cyl', [0.12, 0.12, 1.8], '#c9ced6', [0.4, 0.95, 0], STEEL],
];
const BELL: readonly PropPart[] = [
  ['cyl', [0.35, 1.15, 0.9], '#ffc83d', [0, -0.55, 0], { ...STEEL, detail: 20 }],
  ['ball', [0.3], '#8a5a3c', [0, -1.05, 0], LACK],
  ['ball', [0.42], '#ffc83d', [0, -0.08, 0], STEEL],
];
const POST: readonly PropPart[] = [
  ['box', [0.2, 4.4, 0.2], '#8a5a3c', [-0.9, 2.2, 2.4], MATT],
  ['box', [1.3, 0.2, 0.2], '#8a5a3c', [-0.35, 4.3, 2.4], MATT],
];

type Mixer = Record<'foam' | 'head' | 'whisk' | 'ladle', TransformNode> & { readonly x: number };

class Schaumschlaeger extends KitMinigame<SchaumLogic, SchaumEvent> {
  private readonly mixers = new Map<Slot, Mixer>();
  private bell: TransformNode | null = null;
  private scoopedAt = -9;

  constructor() {
    super(INFO, 'schaum', SchaumLogic, SchaumBot);
  }

  protected async build(stage: MinigameStage, _logic: SchaumLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', TABLE, { zoom: 0.8, targetY: 2 });
    await buildArena(stage, TABLE, { ort: 'kueche', kulisse: true });
    buildParts(stage, stage.node('glockenbalken'), POST, 'glockenbalken', 0);
    this.bell = buildProp(stage, 'glocke', BELL, 0, { y: 4.2, z: 2.4 });
    const count = ctx.players.length;
    const mark = 0.12 + (R.highFrom / R.tipAt) * TALL;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      buildProp(stage, 'glasschuessel', GLASS, slot, { x, z: FRONT, slotColor });
      buildProp(stage, 'schaummarke', MARK, slot, { x, y: mark, z: FRONT });
      this.mixers.set(slot, {
        x,
        foam: buildProp(stage, 'schaum', FOAM_PARTS, slot, { x, y: 0.14, z: FRONT }),
        head: buildProp(stage, 'schaumkrone', HEAD, slot, { x, z: FRONT }),
        whisk: buildProp(stage, 'schneebesen', WHISK, slot, { x, z: FRONT, slotColor }),
        ladle: buildProp(stage, 'schoepfkelle', LADLE, slot, { x, z: FRONT, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SchaumLogic) {
    return input.type === 'move' ? logic.turn(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: SchaumLogic) {
    const bowl = logic.bowl(slot);
    if (!bowl) return undefined;
    if (logic.clock.time < bowl.tippedAt + R.stuckS) return 'übergekippt!';
    return bowl.height >= R.highFrom ? 'richtig hoch!' : undefined;
  }

  protected override banner(logic: SchaumLogic) {
    if (logic.visitAt - logic.clock.time > R.noticeS) return undefined;
    return logic.last ? 'Letzte Kelle zählt doppelt!' : 'Gleich wird geschöpft!';
  }

  protected onEvent(event: SchaumEvent, fx: Sdk.MinigameFx, logic: SchaumLogic): void {
    const x = this.mixers.get(event.slot ?? 1)?.x ?? 0;
    const at = { x, y: TALL + 0.4, z: FRONT };
    switch (event.type) {
      case 'notice': {
        fx.sound('coin', { pitch: 0.6 });
        return;
      }
      case 'scoop': {
        this.scoopedAt = logic.clock.time;
        fx.sound('pop', { volume: 0.4 });
        if ((event.points ?? 0) >= R.fullPoints) fx.burst('stars', at);
        return;
      }
      case 'tip': {
        fx.sound('splash');
        fx.burst('splash', at, PINK);
        const next = this.mixers.get(event.into ?? 1);
        if (next) fx.burst('splash', { ...at, x: next.x }, FOAM);
      }
    }
  }

  protected sync(dt: number, logic: SchaumLogic): void {
    const now = logic.clock.time;
    const rung = logic.visitAt - now <= R.noticeS && !this.over;
    if (this.bell) this.bell.rotation.z = rung ? Math.sin(now * 16) * 0.5 : 0;
    for (const bowl of logic.bowls) this.syncOne(bowl, now, dt);
  }

  private syncOne(bowl: Bowl, now: number, dt: number): void {
    const mixer = this.mixers.get(bowl.slot);
    const figure = this.figures.get(bowl.slot);
    if (!mixer || !figure) return;
    const { x, foam, head, whisk, ladle } = mixer;
    const level = (bowl.height / R.tipAt) * TALL;
    foam.scaling.y = Math.max(0.05, level);
    // Kurz vor dem Rand schwabbelt die Krone.
    const shaky = bowl.height > R.highFrom ? Math.sin(now * 30) * 0.05 : 0;
    head.position.set(x + shaky, 0.14 + level, FRONT);
    head.rotation.y = bowl.crank.turns * 2;
    const angle = bowl.crank.turns * Math.PI * 2;
    whisk.position.set(x + Math.sin(angle) * 0.3, level * 0.6 + 0.4, FRONT + Math.cos(angle) * 0.3);
    whisk.rotation.set(Math.cos(angle) * 0.2, angle * 2, -Math.sin(angle) * 0.2);
    const since = now - this.scoopedAt;
    ladle.setEnabled(since < 0.6);
    ladle.position.set(x + 0.4, TALL + 0.3 + Math.abs(since - 0.2) * 4, FRONT - 0.2);
    const stuck = now < bowl.tippedAt + R.stuckS;
    figure.place(x, 0.55, Math.PI, 0.9 + Math.abs(Math.sin(angle / 2)) * 0.08);
    figure.show({ stunned: stuck, moving: bowl.whisk > 0.4 }, dt, this.over);
  }
}

export const schaumschlaeger: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Schaumschlaeger(),
};
