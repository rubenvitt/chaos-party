/**
 * Seiltanz (MG-073) – Ansicht: hinter vier gespannten Seilen über der Lichtung. Die Kamera bleibt
 * bei der Gruppe, Stützen und Ziel ziehen vorbei. Pfeile am Seil zeigen, wohin die Welle schubst.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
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
import { SeilBot } from './bot.ts';
import { SEILTANZ_INFO as INFO } from './info.ts';
import { SEILTANZ_RULES as R, SeilLogic, type Dancer, type SeilEvent } from './logic.ts';

const CLEARING = arenaLayout({ form: 'eckig', halfX: 6, halfZ: 8 });
const LANE = 2.7;
/** Höhe der Seile, Sicht nach vorn und hinten, Abstand der Stützen (m). */
const HIGH = 2.3;
const REACH = 9;
const POST_GAP = 6;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;

const ROPE: readonly PropPart[] = [
  ['cyl', [0.13, 0.13, REACH * 2], SLOT_COLOR, [0, 0, 0], { ...LACK, rot: [Math.PI / 2] }],
];
/** Stütze unter allen Seilen: ein Balken auf zwei Beinen. */
const TRESTLE: readonly PropPart[] = [
  ['box', [11.4, 0.2, 0.24], '#a5693a', [0, HIGH - 0.2, 0], MATT],
  ['cyl', [0.2, 0.28, HIGH], '#8a5a3c', [-5.2, HIGH / 2 - 0.1, 0], MATT],
  ['cyl', [0.2, 0.28, HIGH], '#8a5a3c', [5.2, HIGH / 2 - 0.1, 0], MATT],
];
const POLE: readonly PropPart[] = [
  ['cyl', [0.08, 0.08, 2.5], '#ffffff', [0, 0, 0], { ...LACK, rot: [0, 0, Math.PI / 2] }],
  ['ball', [0.3], SLOT_COLOR, [-1.25, 0, 0], LACK],
  ['ball', [0.3], SLOT_COLOR, [1.25, 0, 0], LACK],
];
/** Warnpfeil nach rechts (+x). */
const ARROW: readonly PropPart[] = [
  ['box', [0.6, 0.2, 0.08], '#ff5a3c', [-0.2, 0, 0], { emissive: 0.7 }],
  [
    'cyl',
    [0, 0.6, 0.5],
    '#ff5a3c',
    [0.3, 0, 0],
    { emissive: 0.7, detail: 3, rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.3] },
  ],
];
const GOAL: readonly PropPart[] = [
  ['box', [11.6, 0.8, 0.16], '#ffffff', [0, HIGH + 3.2, 0], LACK],
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    const at = [(n - 3.5) * 1.45, HIGH + 3.2 + (n % 2 ? 0.2 : -0.2), 0];
    return ['box', [0.72, 0.4, 0.18], '#1d1410', at];
  }),
  ['cyl', [0.24, 0.3, HIGH + 3.6], '#e0233d', [-5.8, (HIGH + 3.6) / 2, 0], LACK],
  ['cyl', [0.24, 0.3, HIGH + 3.6], '#e0233d', [5.8, (HIGH + 3.6) / 2, 0], LACK],
];

type Gear = Record<'rope' | 'pole' | 'arrow', TransformNode> & { readonly x: number };

class Seiltanz extends KitMinigame<SeilLogic, SeilEvent> {
  private readonly gear = new Map<Slot, Gear>();
  private trestles: NodePool<TransformNode> | null = null;
  private goal: TransformNode | null = null;
  /** Welche Stelle der Strecke (m) in der Bildmitte liegt. */
  private anchor = 0;

  constructor() {
    super(INFO, 'seiltanz', SeilLogic, SeilBot);
  }

  protected async build(stage: MinigameStage, _logic: SeilLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'verfolger', CLEARING, { zoom: 0.92, targetY: 2.4 });
    await buildArena(stage, CLEARING, { ort: 'wald', kulisse: true });
    this.trestles = await propPool(stage, 'seilstuetze', TRESTLE, 4);
    this.goal = buildProp(stage, 'zielbogen', GOAL, 0, { hidden: true });
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      this.gear.set(slot, {
        x,
        rope: buildProp(stage, 'seil', ROPE, slot, { x, y: HIGH, slotColor }),
        pole: buildProp(stage, 'balancierstange', POLE, slot, { slotColor }),
        arrow: buildProp(stage, 'wellenpfeil', ARROW, slot, { hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: SeilLogic): SeilEvent | null {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.shake(slot) : null;
  }

  protected override status(slot: Slot, logic: SeilLogic) {
    const me = logic.dancer(slot);
    if (!me) return undefined;
    if (logic.hangs(me)) return 'hängt am Seil';
    if (logic.waves.some(({ by }) => by !== slot)) return 'Stehen bleiben!';
    return me.shaker.ready(logic.clock.time) ? 'A: rütteln' : undefined;
  }

  protected onEvent({ slot, type }: SeilEvent, fx: Sdk.MinigameFx): void {
    const { x = 0 } = this.gear.get(slot) ?? {};
    const z = this.figures.get(slot)?.root.position.z ?? 0;
    const at = { x, y: HIGH + 0.4, z };
    switch (type) {
      case 'shake': {
        fx.sound('buzz', { volume: 0.5 });
        return;
      }
      case 'hit': {
        fx.sound('bump', { volume: 0.5 });
        fx.burst('impact', at);
        return;
      }
      case 'braced': {
        fx.sound('tick', { volume: 0.4 });
        return;
      }
      case 'fall': {
        fx.sound('fall');
        fx.burst('dust', at);
        return;
      }
      case 'climb': {
        fx.sound('pop', { volume: 0.4 });
        return;
      }
      case 'finish': {
        fx.sound('cheer');
        fx.burst('confetti', at);
      }
    }
  }

  protected sync(dt: number, logic: SeilLogic, stage: MinigameStage): void {
    const { dancers } = logic;
    const mean = dancers.reduce((sum, { distance }) => sum + distance, 0) / dancers.length;
    const first = Math.max(...dancers.map(({ distance }) => distance));
    const want = Math.max(mean + 1.5, first - 4);
    const blend = stage.ctx.testMode ? 1 : Math.min(1, dt * 3);
    this.anchor += (want - this.anchor) * blend;
    const live = new Set<number>();
    const from = Math.ceil((this.anchor - REACH + 1) / POST_GAP);
    for (let n = Math.max(0, from); n * POST_GAP < this.anchor + REACH; n++) {
      if (n * POST_GAP >= R.course) break;
      live.add(n);
      const post = this.trestles?.acquire(n);
      if (post) post.position.z = n * POST_GAP - this.anchor;
    }
    this.trestles?.retain(live);
    this.goal?.setEnabled(R.course - this.anchor < REACH + 1);
    if (this.goal) this.goal.position.z = R.course - this.anchor;
    for (const who of dancers) this.syncOne(who, logic, dt);
  }

  private syncOne(who: Dancer, logic: SeilLogic, dt: number): void {
    const gear = this.gear.get(who.slot);
    const figure = this.figures.get(who.slot);
    if (!gear || !figure) return;
    const now = logic.clock.time;
    const { arrow, pole, rope, x } = gear;
    const z = Math.max(-6.2, who.distance - this.anchor);
    const hangs = logic.hangs(who) && !this.over;
    const wave = logic.waves[0];
    rope.position.y = HIGH + (wave ? Math.sin(now * 34) * 0.07 : 0);
    figure.place(x, z, 0, hangs ? HIGH - 1.75 : HIGH + 0.06);
    const roll = hangs ? Math.sin(now * 5) * 0.25 : -who.lean * 0.95;
    figure.root.rotation.z = roll;
    figure.show({ stunned: hangs, moving: who.pace > 0.3 }, dt, this.over);
    pole.setEnabled(!hangs && !this.over);
    pole.position.set(x - Math.sin(roll) * 0.95, HIGH + Math.cos(roll) * 0.95, z + 0.45);
    pole.rotation.z = roll * 1.2;
    const threat = logic.waves.find(({ by }) => by !== who.slot);
    arrow.setEnabled(threat !== undefined && !hangs && !this.over);
    if (!threat) return;
    const beat = (now - threat.from) / R.waveS;
    arrow.position.set(x + threat.side * (0.7 + beat * 0.3), HIGH + 0.75, z - 0.3);
    arrow.scaling.set(threat.side * (0.7 + beat * 0.6), 0.7 + beat * 0.6, 1);
  }
}

export const seiltanz: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Seiltanz(),
};
