/**
 * Kühlschrank-Glück (MG-104) – Ansicht: Mitternacht in der Küche. Alle stehen vor dem Kühlschrank,
 * links und rechts warten die Körbchen. Hat es einmal gegrummelt, glühen im Dunkeln zwei Augen.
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
import { KuehlBot } from './bot.ts';
import { KUEHLSCHRANK_GLUECK_INFO as INFO } from './info.ts';
import { KuehlLogic, type KuehlEvent, type Snacker } from './logic.ts';

const KITCHEN = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 3.6 });
const MATT = { finish: 'matt', detail: 20 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const UP = Math.PI / 2;
const BACK = 2.4;

const FRIDGE: readonly PropPart[] = [
  ['box', [3.4, 5, 0.3], '#cfe6ee', [0, 2.6, 0.9], LACK],
  ['box', [0.25, 5, 1.8], '#e9f3f6', [-1.7, 2.6, 0.1], LACK],
  ['box', [0.25, 5, 1.8], '#e9f3f6', [1.7, 2.6, 0.1], LACK],
  ['box', [3.65, 0.25, 1.8], '#e9f3f6', [0, 5.1, 0.1], LACK],
  ['box', [3.65, 0.3, 1.8], '#e9f3f6', [0, 0.15, 0.1], LACK],
  ['box', [3.2, 0.08, 1.4], '#8fb6c4', [0, 1.5, 0.1], LACK],
  ['box', [3.2, 0.08, 1.4], '#8fb6c4', [0, 3.75, 0.1], LACK],
  ['cyl', [0.55, 0.45, 0.8], '#e0233d', [-1, 4.2, 0.3], LACK],
  ['cyl', [0.4, 0.5, 0.9], '#ffffff', [-0.2, 4.25, 0.3], LACK],
  ['box', [0.8, 0.5, 0.6], '#ffcf33', [0.9, 4.05, 0.3], LACK],
  ['ball', [0.6], '#7bc043', [-0.9, 0.7, 0.2], LACK],
  ['ball', [0.55], '#ff7a00', [-0.3, 0.65, 0.2], LACK],
];
/** Tür mit Angel links (Ursprung = Angel). */
const DOOR: readonly PropPart[] = [
  ['box', [3.6, 5.05, 0.25], '#f7fbfc', [1.8, 2.6, 0], LACK],
  ['box', [0.14, 1.3, 0.2], '#8a94a6', [3.3, 2.9, -0.2], LACK],
  ['ball', [0.36, 0.36, 0.16], '#ff5fa2', [1.2, 3.7, -0.15], LACK],
  ['ball', [0.36, 0.36, 0.16], '#ffd43b', [2.1, 3.3, -0.15], LACK],
];
const LIGHT: readonly PropPart[] = [
  ['box', [3.1, 4.6, 0.05], '#fff6c9', [0, 2.6, 0.7], { emissive: 0.8 }],
];
const EYES: readonly PropPart[] = [-0.42, 0.42].flatMap((x): PropPart[] => [
  ['ball', [0.62, 0.62, 0.3], '#f4ff6b', [x, 0, 0], { ...LACK, emissive: 0.8 }],
  ['ball', [0.2, 0.42, 0.2], '#1d1410', [x, 0, -0.12], LACK],
]);
const MONSTER: readonly PropPart[] = [
  ['cyl', [1.5, 1.7, 2.6], '#4f9a3a', [0, 1.5, 0], LACK],
  ['ball', [1.5, 1.3, 1.5], '#5fb046', [0, 2.8, 0], LACK],
  ['ball', [0.24], '#3b7a2a', [-0.6, 1.4, -0.6], LACK],
  ['ball', [0.24], '#3b7a2a', [0.5, 0.9, -0.7], LACK],
  ['box', [1, 0.44, 0.3], '#1d1410', [0, 2.05, -0.72], MATT],
  ...[-0.35, -0.12, 0.12, 0.35].map((x): PropPart => {
    return ['cyl', [0.2, 0, 0.24], '#ffffff', [x, 2.15, -0.85], { ...LACK, detail: 4 }];
  }),
  ['cyl', [0.3, 0.3, 1.5], '#5fb046', [-1.2, 1.9, -0.3], { ...LACK, rot: [0, 0, 0.9] }],
  ['cyl', [0.3, 0.3, 1.5], '#5fb046', [1.2, 1.9, -0.3], { ...LACK, rot: [0, 0, -0.9] }],
];
/** Sieben Leckereien, jede größer als die davor. */
const TREATS: readonly (readonly PropPart[])[] = [
  [['cyl', [0, 0.8, 0.35], '#ffcf33', [0, 0.18, 0], { ...LACK, detail: 3 }]],
  [
    ['ring', [0.9, 0.34], '#c98b4f', [0, 0.45, 0], { ...LACK, rot: [UP] }],
    ['ring', [0.9, 0.26], '#ff9fc4', [0, 0.45, -0.08], { ...LACK, rot: [UP] }],
  ],
  [
    ['cyl', [1, 0.8, 0.5], '#ffffff', [0, 0.25, 0], LACK],
    ['ball', [0.9, 0.5, 0.9], '#ffe9a8', [0, 0.5, 0], LACK],
  ],
  [
    ['box', [1.2, 0.18, 0.9], '#e8c07a', [0, 0.1, 0], LACK],
    ['box', [1.3, 0.12, 1], '#7bc043', [0, 0.26, 0], LACK],
    ['box', [1.2, 0.14, 0.9], '#e0233d', [0, 0.38, 0], LACK],
    ['box', [1.2, 0.2, 0.9], '#e8c07a', [0, 0.54, 0], LACK],
  ],
  [
    ['cyl', [1.3, 1, 0.22], '#e8b04a', [0, 0.11, 0], { ...LACK, rot: [0, 0, 0] }],
    ['cyl', [1.2, 1.2, 0.08], '#ff7a00', [0, 0.25, 0], LACK],
    ['ball', [0.28], '#e0233d', [-0.3, 0.32, -0.1], LACK],
    ['ball', [0.28], '#e0233d', [0.25, 0.32, 0.15], LACK],
  ],
  [
    ['ball', [1.3, 0.9, 0.9], '#b5651d', [0, 0.5, 0], LACK],
    ['cyl', [0.18, 0.18, 0.7], '#ffffff', [0.8, 0.6, 0], { ...LACK, rot: [0, 0, -1] }],
    ['ball', [0.3], '#ffffff', [1.1, 0.8, 0], LACK],
  ],
  [
    ['cyl', [1.6, 1.6, 0.5], '#ff9fc4', [0, 0.25, 0], LACK],
    ['cyl', [1.1, 1.1, 0.45], '#ffffff', [0, 0.7, 0], LACK],
    ['ball', [0.4], '#e0233d', [0, 1.05, 0], LACK],
  ],
];
const BASKET: readonly PropPart[] = [
  ['cyl', [1.9, 1.6, 0.4], '#a8784a', [0, 0.2, 0], MATT],
  ['cyl', [1.6, 1.6, 0.1], SLOT_COLOR, [0, 0.4, 0], MATT],
];
const CRUMB: readonly PropPart[] = [['ball', [0.26, 0.2, 0.26], '#e8b04a', [0, 0.1, 0], LACK]];
const DISH: readonly PropPart[] = [['cyl', [2.1, 1.6, 0.14], '#ffffff', [0, 0.1, 0], LACK]];
/** Zeigt nur, dass jemand gewählt hat, nicht was. */
const CHOSEN: readonly PropPart[] = [
  ['ball', [0.42], '#ffffff', [0, 0, 0], { ...LACK, emissive: 0.4 }],
  ['ball', [0.2], '#1d1410', [0, 0, -0.16], LACK],
];
const TIMER: readonly PropPart[] = [
  ['box', [3.6, 0.2, 0.2], '#ff7a00', [0, 0, 0], { ...LACK, emissive: 0.5 }],
];

class KuehlschrankGlueck extends KitMinigame<KuehlLogic, KuehlEvent> {
  private readonly treats: TransformNode[] = [];
  private readonly stage3d = new Map<string, TransformNode>();
  private readonly marks = new Map<Slot, TransformNode>();
  private readonly homes = new Map<Slot, { stand: number; bed: number }>();
  /** Wie weit jemand schon auf dem Weg ins Körbchen ist, 0–1. */
  private readonly away = new Map<Slot, number>();
  private crumbs: NodePool<TransformNode> | null = null;
  private open = 0;

  constructor() {
    super(INFO, 'kuehl', KuehlLogic, KuehlBot);
  }

  protected async build(stage: MinigameStage, _logic: KuehlLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', KITCHEN, {
      position: { x: 0, y: 7.2, z: -13.5 },
      target: { x: 0, y: 2.1, z: 0.4 },
    });
    await buildArena(stage, KITCHEN, { ort: 'kueche', kulisse: true });
    const put = (role: string, parts: readonly PropPart[], x = 0, y = 0, z = BACK) => {
      this.stage3d.set(role, buildProp(stage, role, parts, 0, { x, y, z }));
    };
    put('kuehlschrank', FRIDGE);
    put('kuehltuer', DOOR, -1.8, 0, BACK - 0.95);
    put('kuehllicht', LIGHT);
    put('augen', EYES, 0, 2.7, BACK - 0.5);
    put('gurkenmonster', MONSTER);
    put('zeitbalken', TIMER, 0, 5.6, BACK - 0.6);
    buildProp(stage, 'resteteller', DISH, 0, { z: -2.7 });
    await stage.pace();
    for (const [look, parts] of TREATS.entries()) {
      this.treats.push(buildProp(stage, 'leckerei', parts, look, { y: 1.65, z: BACK - 0.5 }));
    }
    this.crumbs = await mergedPool(stage, 'krume', CRUMB, 9);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const middle = index - (count - 1) / 2;
      const bed = Math.sign(middle) * (4 + Math.floor(Math.abs(middle)) * 2.1);
      this.homes.set(slot, { stand: middle * 1.55, bed });
      buildProp(stage, 'koerbchen', BASKET, slot, { x: bed, z: -0.9, slotColor });
      this.marks.set(slot, buildProp(stage, 'gewaehlt', CHOSEN, slot, { hidden: true }));
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.6 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KuehlLogic): KuehlEvent | null {
    if (input.type !== 'press') return null;
    return logic.choose(slot, input.button === 'a' ? 'bleiben' : 'gehen');
  }

  protected override status(slot: Slot, logic: KuehlLogic) {
    const snacker = logic.snacker(slot);
    if (!snacker) return undefined;
    if (!snacker.up) return snacker.scared ? 'erschrocken' : 'im Bett';
    const pot = logic.bank.pot(slot);
    return pot > 0 ? `+${pot} im Bauch` : undefined;
  }

  protected override banner(logic: KuehlLogic) {
    if (logic.phase === 'schreck') return 'Das Gurkenmonster!';
    if (logic.phase === 'waehlen')
      return logic.growls > 0 ? 'Es ist wach. Trotzdem?' : 'Noch ein Happen?';
    return undefined;
  }

  protected onEvent(event: KuehlEvent, fx: Sdk.MinigameFx): void {
    const front = { x: 0, y: 2.4, z: BACK - 1.2 };
    switch (event.type) {
      case 'choose': {
        fx.sound('tick', { volume: 0.4 });
        return;
      }
      case 'bed': {
        fx.sound(event.amount > 0 ? 'coin' : 'whoosh', { volume: 0.5 });
        return;
      }
      case 'treat': {
        fx.sound('pop', { volume: 0.6, pitch: 0.8 + event.look * 0.07 });
        fx.burst('sparkle', front);
        return;
      }
      case 'growl': {
        fx.sound('buzz', { volume: 0.7, pitch: 0.5 });
        fx.shake(0.1);
        return;
      }
      case 'scare': {
        fx.sound('fall', { volume: 0.9 });
        fx.burst('impact', front, '#5fb046');
        fx.shake(0.3);
        return;
      }
      case 'night': {
        fx.sound('whoosh', { volume: 0.3, pitch: 0.7 });
        return;
      }
      case 'dawn': {
        fx.sound('go', { volume: 0.4 });
      }
    }
  }

  protected sync(dt: number, logic: KuehlLogic): void {
    const now = logic.clock.time;
    const { phase } = logic;
    const wide = phase === 'zeigen' || phase === 'schreck';
    const pace = dt === 0 ? 1 : Math.min(1, dt * 14);
    this.open += ((wide ? 1 : 0) - this.open) * pace;
    const node = (role: string) => this.stage3d.get(role);
    const door = node('kuehltuer');
    if (door) door.rotation.y = this.open * 2;
    node('kuehllicht')?.setEnabled(phase === 'zeigen' && logic.shown !== null);
    // Nach dem ersten Grummeln schaut es bei jedem Öffnen heraus.
    node('augen')?.setEnabled(phase === 'zeigen' && logic.growls > 0);
    const monster = node('gurkenmonster');
    monster?.setEnabled(phase === 'schreck');
    monster?.position.set(0, 0.1 + Math.abs(Math.sin(now * 9)) * 0.35, BACK - 1 - this.open * 0.5);
    const timer = node('zeitbalken');
    timer?.setEnabled(phase === 'waehlen');
    if (timer) timer.scaling.x = Math.max(0.01, logic.timeLeft);
    for (const [look, treat] of this.treats.entries()) {
      treat.setEnabled(phase === 'zeigen' && logic.shown === look);
      treat.position.z = BACK - 0.4 - this.open * 1.1;
      treat.position.y = 1.65 + Math.sin(now * 5) * 0.06;
      treat.scaling.setAll(1.35);
    }
    this.crumbs?.releaseAll();
    for (let n = 0; n < Math.min(9, logic.crumbs); n++) {
      const angle = n * 2.4;
      const reach = 0.13 + n * 0.07;
      const crumb = this.crumbs?.acquire(n);
      crumb?.position.set(Math.cos(angle) * reach, 0.17, -2.7 + Math.sin(angle) * reach);
    }
    for (const snacker of logic.snackers) this.syncSnacker(snacker, logic, dt);
  }

  private syncSnacker(snacker: Snacker, logic: KuehlLogic, dt: number): void {
    const { slot, up } = snacker;
    const home = this.homes.get(slot);
    const figure = this.figures.get(slot);
    if (!home) return;
    const goal = up ? 0 : 1;
    const before = this.away.get(slot) ?? goal;
    const step = dt * 1.9;
    const share = before + Math.max(-step, Math.min(step, goal - before));
    this.away.set(slot, share);
    const moving = Math.abs(goal - share) > 0.01;
    const x = home.stand + (home.bed - home.stand) * share;
    const sleeping = share >= 1;
    const heading = moving
      ? Math.sign(home.bed - home.stand) * (up ? -UP : UP)
      : Math.PI * (share * 1);
    figure?.place(x, -0.9, heading, sleeping ? 0.45 : 0);
    const scared = snacker.scared && logic.phase === 'schreck';
    figure?.show({ stunned: scared, moving }, dt, this.over);
    const mark = this.marks.get(slot);
    mark?.setEnabled(up && snacker.choice !== null && logic.phase === 'waehlen');
    mark?.position.set(x, 2.95, -0.9);
  }
}

export const kuehlschrankGlueck: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KuehlschrankGlueck(),
};
