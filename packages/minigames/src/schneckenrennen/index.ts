/**
 * Schneckenrennen (MG-081) – Ansicht: von oben auf vier Salatbahnen. Jede Bahn rollt für sich,
 * damit alle gleich weit voraus sehen. Der Vogelschatten wird kleiner und dunkler, bis es pickt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  goalLine,
  KitMinigame,
  LaneView,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  showAt,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SchneckenBot } from './bot.ts';
import { SCHNECKENRENNEN_INFO as INFO } from './info.ts';
import { SCHNECKEN_RULES as R, SchneckenLogic, type SchneckenEvent, type Snail } from './logic.ts';

const LANE = 3;
const HALF_Z = 7;
const BEDS = arenaLayout({ form: 'eckig', halfX: 6.2, halfZ: HALF_Z });
/** Abstand der Salatblätter auf einer Bahn. */
const LEAF_GAP = 4.7;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 16 } as const;

const SHELL: readonly PropPart[] = [
  ['ball', [1.5, 1.4, 1.5], SLOT_COLOR, [0, 0.75, 0], LACK],
  ['ring', [1.1, 0.2], '#fff3d6', [0.42, 0.8, 0], { ...LACK, rot: [0, 0, 1.2] }],
  ['ring', [1.1, 0.2], '#fff3d6', [-0.42, 0.8, 0], { ...LACK, rot: [0, 0, -1.2] }],
  ['ball', [0.5, 0.4, 0.5], '#fff3d6', [0, 1.35, 0], LACK],
];
const FOOT: readonly PropPart[] = [
  ['ball', [0.95, 0.4, 2.5], '#f2c48d', [0, 0.2, 0.25], { ...MATT, detail: 14 }],
];
const LEAF: readonly PropPart[] = [
  ['ball', [1.1, 0.16, 0.8], '#4fae3d', [0.75, 0.04, 0], { ...MATT, rot: [0, 0.6, 0] }],
  ['ball', [0.8, 0.14, 0.6], '#6cc64f', [-0.8, 0.04, 0.9], { ...MATT, rot: [0, -0.5, 0] }],
];
const SHADOW: readonly PropPart[] = [
  ['disc', [2], '#1d2430', [0, 0.09, 0], { alpha: 0.5, detail: 24 }],
  ['ring', [2, 0.12], '#ff5a3c', [0, 0.1, 0], { emissive: 0.6, detail: 28, scale: [1, 0.3, 1] }],
];
const BIRD: readonly PropPart[] = [
  ['ball', [0.9, 0.8, 1.3], '#3f5f8f', [0, 0, 0], MATT],
  ['ball', [0.62], '#4f74ad', [0, 0.25, 0.7], MATT],
  ['cyl', [0, 0.26, 0.6], '#ffb52e', [0, 0.2, 1.2], { ...LACK, rot: [Math.PI / 2, 0, 0] }],
  ['box', [2.6, 0.08, 0.8], '#2f4a73', [0, 0.2, -0.1], MATT],
];

interface Racer {
  readonly x: number;
  readonly shell: TransformNode;
  readonly foot: TransformNode;
  readonly shadow: TransformNode;
  readonly bird: TransformNode;
  readonly goal: TransformNode;
  /** Zuletzt gepickt (Spielzeit), für den Abflug des Vogels. */
  peckAt: number;
}

class Schneckenrennen extends KitMinigame<SchneckenLogic, SchneckenEvent> {
  private readonly lanes = new Map<Slot, Racer>();
  private readonly view = new LaneView(4);
  private leaves: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'schnecken', SchneckenLogic, SchneckenBot);
  }

  protected async build(stage: MinigameStage, _logic: SchneckenLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', BEDS, { zoom: 0.86 });
    await buildArena(stage, BEDS, { ort: 'garten', kulisse: true });
    this.leaves = await propPool(stage, 'salatblatt', LEAF, 16);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      this.lanes.set(slot, {
        ...{ x, peckAt: -9 },
        shell: buildProp(stage, 'schneckenhaus', SHELL, slot, { slotColor }),
        foot: buildProp(stage, 'schneckenfuss', FOOT, slot),
        shadow: buildProp(stage, 'vogelschatten', SHADOW, slot, { x, hidden: true }),
        bird: buildProp(stage, 'vogel', BIRD, slot, { x, hidden: true }),
        goal: buildProp(stage, 'ziellinie', goalLine(LANE - 0.3), slot, { x, hidden: true }),
      });
      await stage.pace();
      this.figures.set(slot, await SlotFigure.create(stage, player, { badgeHeight: 2.6 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SchneckenLogic): SchneckenEvent | null {
    if (input.type !== 'press' && input.type !== 'release') return null;
    const on = input.type === 'press';
    return input.button === 'a' ? logic.crawl(slot, on) : logic.hide(slot, on);
  }

  protected override status(slot: Slot, logic: SchneckenLogic) {
    const me = logic.snail(slot);
    if (!me) return undefined;
    if (logic.clock.time < me.stunUntil) return 'Aua!';
    if (me.rolling > 0) return 'kullert';
    if (me.hiddenAt >= 0) return 'im Haus';
    return logic.birds.some((bird) => bird.slot === slot) ? 'Vogel!' : undefined;
  }

  protected onEvent(event: SchneckenEvent, fx: Sdk.MinigameFx, logic: SchneckenLogic): void {
    const lane = this.lanes.get(event.slot);
    const at = { x: lane?.x ?? 0, y: 0.8, z: this.view.at(event.slot) };
    switch (event.type) {
      case 'hide':
        fx.sound('pop', { volume: 0.4, pitch: 0.8 });
        return;
      case 'feint':
        fx.sound('whoosh', { volume: 0.3, pitch: 1.3 });
        return;
      case 'peck':
      case 'roll':
        if (lane) lane.peckAt = logic.clock.time;
        fx.sound('hit', { volume: 0.8 });
        fx.burst(event.type === 'peck' ? 'impact' : 'dust', at);
        if (event.type === 'peck') fx.shake(0.1);
        else fx.sound('far' in event && event.far ? 'score' : 'bump', { volume: 0.6 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: SchneckenLogic, stage: MinigameStage): void {
    this.view.update(logic.snails, dt, stage.ctx.testMode || dt === 0);
    const live = new Set<number>();
    for (const snail of logic.snails) this.syncOne(snail, logic, dt, live);
    this.leaves?.retain(live);
  }

  private syncOne(snail: Snail, logic: SchneckenLogic, dt: number, live: Set<number>): void {
    const { slot } = snail;
    const lane = this.lanes.get(slot);
    const figure = this.figures.get(slot);
    if (!lane || !figure) return;
    const now = logic.clock.time;
    const { bird, foot, goal, shadow, shell, x } = lane;
    const z = this.view.at(slot);
    const start = this.view.place(slot, 0);
    for (let n = Math.ceil((-HALF_Z - start) / LEAF_GAP); ; n++) {
      const at = start + n * LEAF_GAP;
      if (at > HALF_Z - 0.6) break;
      const key = n * 10 + slot;
      live.add(key);
      this.leaves?.acquire(key).position.set(x, 0, at);
    }
    showAt(goal, this.view.place(slot, R.course), -HALF_Z, HALF_Z);
    const inside = snail.hiddenAt >= 0 && !this.over;
    const stunned = now < snail.stunUntil && !this.over;
    // Kriechen: Der Fuß streckt sich und zieht das Haus nach.
    const pulse = snail.pace > 0.05 && !inside ? Math.sin(now * 7) * 0.12 : 0;
    figure.place(x, z + 0.75 + pulse, 0, 0.25);
    figure.root.setEnabled(!inside);
    figure.show({ stunned, moving: snail.pace > 0.2 }, dt, this.over);
    foot.setEnabled(!inside);
    foot.position.set(x, 0, z);
    foot.scaling.z = 1 + pulse;
    shell.position.set(x, 0, z - 0.45);
    // Kullern: Das Haus dreht sich um seine Mitte.
    if (snail.rolling > 0) shell.rotation.x += dt * 13;
    else shell.rotation.x = 0;
    shell.position.y = snail.rolling > 0 ? 0.75 - Math.cos(shell.rotation.x) * 0.75 : 0;
    if (snail.rolling > 0) shell.position.z -= Math.sin(shell.rotation.x) * 0.75;
    const threat = this.over ? undefined : logic.birds.find((other) => other.slot === slot);
    const near = threat ? (now - threat.from) / (threat.at - threat.from) : 0;
    shadow.setEnabled(threat !== undefined);
    shadow.position.z = z;
    shadow.scaling.setAll(2.1 - near * 1.35);
    // Der Vogel selbst ist erst im letzten Moment da und fliegt gleich wieder weg.
    const away = now - lane.peckAt;
    const dives = threat !== undefined && !threat.feint && near > 0.8;
    bird.setEnabled(!this.over && (dives || away < 0.6));
    const height = dives ? 1.8 + (1 - near) * 30 : 1.8 + away * 12;
    bird.position.set(x, height, z - 0.9 + (dives ? 0 : away * 6));
    bird.rotation.x = dives ? 0.7 : -0.4;
  }
}

export const schneckenrennen: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Schneckenrennen(),
};
