/**
 * Zähneputz-Wette (MG-057) – Ansicht: ein offener Mund als Spielfeld, zwei Reihen großer Zähne. Auf
 * jedem klebt Schmutz, der beim Rubbeln schrumpft. Die Figuren reiten auf ihren Zahnbürsten.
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
import { GebissBot } from './bot.ts';
import { ZAEHNEPUTZ_WETTE_INFO as INFO } from './info.ts';
import { GEBISS_RULES as R, GebissLogic, type GebissEvent, type Monster } from './logic.ts';

const MOUTH = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
/** Oberkante der Zähne: Bürsten gleiten darüber. */
const TOP = 0.55;
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const GUMS: readonly PropPart[] = [
  [
    'cyl',
    [13.2, 13.4, 0.16],
    '#ff8fa8',
    [0, 0.06, 0],
    { ...MATT, detail: 40, scale: [1, 1, 0.58] },
  ],
  ['cyl', [10.6, 10.6, 0.1], '#a83253', [0, 0.12, 0], { ...MATT, detail: 40, scale: [1, 1, 0.3] }],
  ['ball', [4.6, 0.3, 1.5], '#ff6f91', [0, 0.18, 0], { ...MATT, detail: 24 }],
];
const TOOTH: readonly PropPart[] = [
  ['box', [1.5, 0.42, 1.36], '#ffffff', [0, 0.32, 0], LACK],
  ['ball', [0.78, 0.3, 0.7], '#ffffff', [-0.36, 0.5, 0.28], LACK],
  ['ball', [0.78, 0.3, 0.7], '#ffffff', [0.36, 0.5, 0.28], LACK],
  ['ball', [0.78, 0.3, 0.7], '#ffffff', [-0.36, 0.5, -0.28], LACK],
  ['ball', [0.78, 0.3, 0.7], '#ffffff', [0.36, 0.5, -0.28], LACK],
];
const DIRT: readonly PropPart[] = [
  ['ball', [1.2, 0.26, 1], '#9a7b2f', [0, 0, 0], MATT],
  ['ball', [0.6, 0.28, 0.6], '#6f8f3a', [0.34, 0.04, 0.24], MATT],
  ['ball', [0.5, 0.26, 0.5], '#6b4a22', [-0.36, 0.04, -0.18], MATT],
];
const BRUSH: readonly PropPart[] = [
  ['box', [0.62, 0.2, 1.15], SLOT_COLOR, [0, 0.36, 0], LACK],
  ['box', [0.26, 0.16, 1.7], SLOT_COLOR, [0, 0.4, -1.3], LACK],
  ['box', [0.56, 0.28, 0.5], '#ffffff', [0, 0.14, 0.28], MATT],
  ['box', [0.56, 0.28, 0.42], '#7fd4ff', [0, 0.14, -0.26], MATT],
];
const SUDS: readonly PropPart[] = [
  [-0.5, 0.2, 0.42],
  [0.5, 0.05, 0.5],
  [0.1, 0.5, 0.36],
].map(([x = 0, z = 0, size = 0.4]): PropPart => {
  return ['ball', [size], '#ffffff', [x, 0.1, z], { ...MATT, alpha: 0.9, emissive: 0.2 }];
});
const MONSTER: readonly PropPart[] = [
  ['ball', [0.95, 0.85, 0.85], '#7b3fb8', [0, 0.42, 0], LACK],
  ['cyl', [0, 0.24, 0.42], '#ffd43b', [-0.28, 0.9, 0], { ...LACK, rot: [0, 0, 0.35] }],
  ['cyl', [0, 0.24, 0.42], '#ffd43b', [0.28, 0.9, 0], { ...LACK, rot: [0, 0, -0.35] }],
  ['ball', [0.24], '#ffffff', [-0.18, 0.58, -0.36], LACK],
  ['ball', [0.24], '#ffffff', [0.18, 0.58, -0.36], LACK],
  ['ball', [0.11], '#2b2426', [-0.18, 0.58, -0.47], LACK],
  ['ball', [0.11], '#2b2426', [0.18, 0.58, -0.47], LACK],
];

type Rider = Record<'brush' | 'suds', TransformNode> & { heading: number };

class ZaehneputzWette extends KitMinigame<GebissLogic, GebissEvent> {
  private readonly dirt: TransformNode[] = [];
  private readonly monsters: TransformNode[] = [];
  private readonly riders = new Map<Slot, Rider>();

  constructor() {
    super(INFO, 'gebiss', GebissLogic, GebissBot);
  }

  protected async build(stage: MinigameStage, logic: GebissLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', MOUTH, {
      position: { x: 0, y: 10.6, z: -8.6 },
      target: { x: 0, y: 0.2, z: -0.3 },
    });
    await buildArena(stage, MOUTH, { ort: 'bad', kulisse: true });
    buildParts(stage, stage.node('zahnfleisch'), GUMS, 'zahnfleisch', 0);
    for (const { id, x, z } of logic.teeth) {
      await stage.pace();
      buildProp(stage, 'zahn', TOOTH, id, { x, z });
      this.dirt.push(buildProp(stage, 'schmutz', DIRT, id, { x, y: 0.68, z }));
    }
    for (let id = 0; id < R.lateMonsters; id++) {
      this.monsters.push(buildProp(stage, 'karies', MONSTER, id, { hidden: true }));
    }
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const brush = buildProp(stage, 'zahnbuerste', BRUSH, slot, { slotColor });
      const suds = buildProp(stage, 'putzschaum', SUDS, slot, { hidden: true });
      this.riders.set(slot, { brush, suds, heading: 0 });
      const figure = await SlotFigure.create(stage, player);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: GebissLogic) {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected onEvent({ type, at: spot }: GebissEvent, fx: Sdk.MinigameFx): void {
    const at = { x: spot.x, y: 1, z: spot.z };
    switch (type) {
      case 'shine': {
        fx.sound('coin', { volume: 0.5, pitch: 1.4 });
        fx.burst('stars', at);
        return;
      }
      case 'kick': {
        fx.sound('hit');
        fx.burst('impact', at, '#7b3fb8');
        return;
      }
      case 'hop': {
        fx.sound('pop', { volume: 0.3, pitch: 0.6 });
      }
    }
  }

  protected sync(dt: number, logic: GebissLogic): void {
    const now = logic.clock.time;
    for (const { id, dirt } of logic.teeth) {
      const node = this.dirt[id];
      node?.setEnabled(dirt > 0);
      node?.scaling.setAll(0.35 + dirt * 0.75);
    }
    for (const [id, node] of this.monsters.entries()) {
      this.syncMonster(node, logic.monsters[id], logic);
    }
    for (const me of logic.brushes) {
      const rider = this.riders.get(me.slot);
      const figure = this.figures.get(me.slot);
      if (!rider || !figure) continue;
      const moving = Math.hypot(me.stickX, me.stickY) > 0.1 && !this.over;
      // Der Stiel zeigt weich nach hinten weg, damit Rubbeln nicht flackert.
      if (moving) {
        const wrap = me.heading - rider.heading;
        rider.heading += Math.atan2(Math.sin(wrap), Math.cos(wrap)) * Math.min(1, dt * 7);
      }
      const buzz = me.scrubbing ? Math.sin(now * 60) * 0.04 : 0;
      rider.brush.position.set(me.x + buzz, TOP, me.z);
      rider.brush.rotation.y = rider.heading;
      rider.suds.setEnabled(me.scrubbing && !this.over);
      rider.suds.position.set(me.x, TOP + 0.1, me.z);
      rider.suds.rotation.y = now * 5;
      figure.place(me.x, me.z, rider.heading, TOP + 0.45);
      figure.show({ stunned: false, moving }, dt, this.over);
    }
  }

  private syncMonster(node: TransformNode, monster: Monster | undefined, logic: GebissLogic) {
    const now = logic.clock.time;
    const to = logic.teeth[monster?.tooth ?? -1];
    const from = logic.teeth[monster?.from ?? -1];
    const here = monster !== undefined && now >= monster.awayUntil && monster.landAt > 0;
    node.setEnabled(here && !this.over);
    if (!monster || !to || !from) return;
    const share = Math.max(0, Math.min(1, 1 - (monster.landAt - now) / R.hopS));
    const x = from.x + (to.x - from.x) * share;
    const z = from.z + (to.z - from.z) * share;
    node.position.set(x, TOP + 0.1 + Math.sin(share * Math.PI) * 1.4, z);
    const chew = share === 1 ? Math.sin(now * 12) * 0.08 : 0;
    node.scaling.set(1 + chew, 1 - chew, 1 + chew);
  }
}

export const zaehneputzWette: Sdk.MinigameModule = {
  info: INFO,
  create: () => new ZaehneputzWette(),
};
