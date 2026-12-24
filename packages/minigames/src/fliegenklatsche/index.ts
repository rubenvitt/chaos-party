/**
 * Fliegenklatsche (MG-046) – Ansicht: eine große Torte auf dem Küchentisch, darüber die Klatschen
 * in Spielerfarbe mit ihrem Schattenring. Fliegen werden beim Naschen sichtbar dicker.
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
import { FliegenBot } from './bot.ts';
import { FLIEGENKLATSCHE_INFO as INFO } from './info.ts';
import {
  FLIEGEN_RULES as R,
  FliegenLogic,
  fatness,
  type FliegenEvent,
  type Insect,
  type Swatter,
} from './logic.ts';

const TABLE = arenaLayout({ form: 'rund', radius: 5.6 });
/** Oberseite der Torte. */
const TOP = 0.75;
const CREAM = '#fff3dc';
const MATT = { finish: 'matt', detail: 40 } as const;
const LACK = { finish: 'lack', detail: 10 } as const;

const CAKE: readonly PropPart[] = [
  ['cyl', [10.2, 10.2, 0.16], '#dfe9f2', [0, 0.08, 0], { finish: 'glanz', detail: 48 }],
  ['cyl', [9.4, 9.6, TOP - 0.25], '#c9824a', [0, 0.38, 0], MATT],
  ['cyl', [9.5, 9.5, 0.2], CREAM, [0, TOP - 0.1, 0], { finish: 'glanz', detail: 48 }],
  ['ring', [9.2, 0.4], '#ff9fc4', [0, TOP, 0], { finish: 'glanz', detail: 40 }],
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    const a = (n / 8) * Math.PI * 2;
    const at = [Math.cos(a) * 4.6, TOP + 0.26, Math.sin(a) * 4.6];
    return ['ball', [0.55], '#e0233d', at, { finish: 'lack', detail: 12 }];
  }),
];
/** Klatsche: Gitterfläche über dem Trefferpunkt, Stiel nach vorn. */
const SWATTER: readonly PropPart[] = [
  ['box', [1.15, 0.08, 1.15], SLOT_COLOR, [0, 0, 0], LACK],
  ...[-0.28, 0, 0.28].flatMap((at): PropPart[] => [
    ['box', [0.07, 0.1, 0.95], '#ffffff', [at, 0.01, 0], LACK],
    ['box', [0.95, 0.1, 0.07], '#ffffff', [0, 0.01, at], LACK],
  ]),
  ['cyl', [0.12, 0.12, 1.7], SLOT_COLOR, [0, 0, -1.35], { ...LACK, rot: [Math.PI / 2, 0, 0] }],
];
const AIM: readonly PropPart[] = [
  ['ring', [R.hitRadius * 2, 0.08], SLOT_COLOR, [], { detail: 24, emissive: 0.5 }],
];
const wings: readonly PropPart[] = [-1, 1].map((side): PropPart => {
  const look = { ...LACK, alpha: 0.75, rot: [0, side * 0.5, 0] };
  return ['ball', [0.2, 0.05, 0.42], '#eaf6ff', [side * 0.17, 0.32, 0.1], look];
});
const FLY: readonly PropPart[] = [
  ['ball', [0.34, 0.3, 0.46], '#2f3547', [0, 0.18, 0], LACK],
  ['ball', [0.17], '#e0233d', [-0.1, 0.22, -0.24], LACK],
  ['ball', [0.17], '#e0233d', [0.1, 0.22, -0.24], LACK],
  ...wings,
];
/** Wespe: gelb mit dunklen Ringen und Stachel, schlanker als jede Fliege. */
const WASP: readonly PropPart[] = [
  ['ball', [0.36, 0.34, 0.74], '#ffc21f', [0, 0.24, 0.05], LACK],
  ['cyl', [0.38, 0.38, 0.1], '#1d1410', [0, 0.24, 0], { ...LACK, rot: [Math.PI / 2, 0, 0] }],
  ['cyl', [0.32, 0.32, 0.1], '#1d1410', [0, 0.24, 0.22], { ...LACK, rot: [Math.PI / 2, 0, 0] }],
  ['cyl', [0.14, 0.02, 0.3], '#1d1410', [0, 0.24, 0.52], { ...LACK, rot: [-Math.PI / 2, 0, 0] }],
  ...wings,
];
const SIZE = [1.05, 1.5, 2.1] as const;
/** Plätze neben der Torte. */
const SEATS = [
  [-6.5, 1.5],
  [6.5, 1.5],
  [-6.2, -2],
  [6.2, -2],
] as const;

class Fliegenklatsche extends KitMinigame<FliegenLogic, FliegenEvent> {
  private pools: Record<'fly' | 'wasp', NodePool<TransformNode>> | null = null;
  private readonly tools = new Map<Slot, { swatter: TransformNode; aim: TransformNode }>();

  constructor() {
    super(INFO, 'fliegen', FliegenLogic, FliegenBot);
  }

  protected async build(stage: MinigameStage, _logic: FliegenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', TABLE, {
      position: { x: 0, y: 12.6, z: -9.6 },
      target: { x: 0, y: 0.4, z: -0.3 },
    });
    await buildArena(stage, TABLE, { ort: 'kueche', kulisse: true });
    buildParts(stage, stage.node('torte'), CAKE, 'torte', 0);
    const count = ctx.players.length + R.extra;
    this.pools = {
      fly: await propPool(stage, 'fliege', FLY, count),
      wasp: await propPool(stage, 'wespe', WASP, 2),
    };
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.tools.set(slot, {
        swatter: buildProp(stage, 'klatsche', SWATTER, slot, { slotColor }),
        aim: buildProp(stage, 'zielring', AIM, slot, { slotColor }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.6 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: FliegenLogic): FliegenEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.swat(slot) : null;
  }

  protected override status(slot: Slot, logic: FliegenLogic) {
    const swatter = logic.swatter(slot);
    if (!swatter) return undefined;
    if (logic.clock.time < swatter.stungUntil) return 'gestochen!';
    return logic.speedOf(swatter) > R.loudSpeed ? 'zu laut' : undefined;
  }

  protected onEvent(event: FliegenEvent, fx: Sdk.MinigameFx): void {
    const at = { x: event.x, y: TOP + 0.4, z: event.z };
    switch (event.type) {
      case 'swat': {
        const points = event.points ?? 1;
        fx.sound('hit', { volume: 0.6, pitch: 1.3 - points * 0.12 });
        fx.burst(points > 1 ? 'stars' : 'sparkle', at);
        if (points > 2) fx.shake(0.15);
        return;
      }
      case 'miss': {
        fx.sound('bump', { volume: 0.3 });
        fx.burst('dust', at, CREAM);
        return;
      }
      case 'sting': {
        fx.sound('buzz', { volume: 0.7 });
        fx.burst('impact', at, '#ffc21f');
        return;
      }
      case 'startle': {
        fx.sound('buzz', { volume: 0.12, pitch: 1.7 });
      }
    }
  }

  protected sync(dt: number, logic: FliegenLogic): void {
    const now = logic.clock.time;
    const live = { fly: new Set<number>(), wasp: new Set<number>() };
    for (const insect of logic.insects) {
      const kind = insect.wasp ? 'wasp' : 'fly';
      live[kind].add(insect.id);
      const node = this.pools?.[kind].acquire(insect.id);
      if (node) this.syncInsect(node, insect, now);
    }
    this.pools?.fly.retain(live.fly);
    this.pools?.wasp.retain(live.wasp);
    for (const [index, swatter] of logic.swatters.entries()) {
      this.syncSwatter(swatter, index, logic, dt);
    }
  }

  private syncInsect(node: TransformNode, insect: Insect, now: number): void {
    const flight = Math.max(0, Math.min(1, 1 - (insect.landAt - now) / R.hopS));
    const x = insect.from.x + (insect.x - insect.from.x) * flight;
    const z = insect.from.z + (insect.z - insect.from.z) * flight;
    const flying = flight < 1;
    const height = Math.sin(flight * Math.PI) * 1.6 + (flying ? (1 - flight) * 0.8 : 0);
    // Erschrocken zittert sie kurz, bevor sie abhebt.
    const scared = insect.startledAt === null ? 0 : Math.sin(now * 60) * 0.08;
    node.position.set(x + scared, TOP + height, z);
    node.rotation.y = flying
      ? Math.atan2(insect.from.x - insect.x, insect.from.z - insect.z)
      : insect.id * 1.7 + Math.sin(now * 3 + insect.id) * 0.25;
    node.scaling.setAll(insect.wasp ? 1.35 : SIZE[fatness(insect)]);
  }

  private syncSwatter(swatter: Swatter, index: number, logic: FliegenLogic, dt: number): void {
    const now = logic.clock.time;
    const { x, z } = swatter;
    const tools = this.tools.get(swatter.slot);
    const hit = swatter.swatAt < 0 ? 0 : Math.max(0, 1 - (now - swatter.swatAt) / 0.2);
    const stung = now < swatter.stungUntil;
    tools?.aim.position.set(x, TOP + 0.06, z);
    tools?.swatter.position.set(x, TOP + 1.25 - hit * 1.05, z);
    if (tools) tools.swatter.rotation.x = stung ? 0.5 + Math.sin(now * 20) * 0.1 : (hit - 1) * 0.3;
    const [seatX, seatZ] = SEATS[index] ?? SEATS[0];
    const figure = this.figures.get(swatter.slot);
    figure?.place(seatX, seatZ, Math.atan2(x - seatX, z - seatZ));
    figure?.show({ stunned: stung, dashing: hit > 0, moving: false }, dt, this.over);
  }
}

export const fliegenklatsche: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Fliegenklatsche(),
};
