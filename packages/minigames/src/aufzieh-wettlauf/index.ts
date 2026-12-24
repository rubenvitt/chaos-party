/**
 * Aufzieh-Wettlauf (MG-090) – Ansicht: schräg auf vier Bahnen mit Hügeln aus Brettern. Der
 * Schlüssel am Blechtier dreht sich, die Anzeige füllt sich, und ab Rot rappelt alles.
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
import { AufziehBot } from './bot.ts';
import { AUFZIEH_WETTLAUF_INFO as INFO } from './info.ts';
import { AUFZIEH_RULES as R, AufziehLogic, type AufziehEvent, type Toy } from './logic.ts';

const LANE = 3;
const LENGTH = 17;
const TRACK = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: LANE, length: LENGTH });
const NEAR = -LENGTH / 2;
const FAR = LENGTH / 2;
const MARK_GAP = 4;
const SMALL = 0.75;
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 14 } as const;
const METAL = { finish: 'metall', detail: 12 } as const;
const WHEEL = { ...LACK, rot: [0, 0, Math.PI / 2] };

/** Blechmaus auf Rädern, fährt nach +z. */
const TOY: readonly PropPart[] = [
  ['ball', [1.1, 0.95, 1.7], SLOT_COLOR, [0, 0.65, 0], LACK],
  ['ball', [0.5, 0.5, 0.14], '#fff3d6', [-0.36, 1.18, 0.45], LACK],
  ['ball', [0.5, 0.5, 0.14], '#fff3d6', [0.36, 1.18, 0.45], LACK],
  ['ball', [0.2], '#1d1410', [0, 0.7, 0.86], LACK],
  ['cyl', [0.44, 0.44, 1.2], '#3b3b44', [0, 0.24, 0.45], WHEEL],
  ['cyl', [0.44, 0.44, 1.2], '#3b3b44', [0, 0.24, -0.45], WHEEL],
];
const KEY: readonly PropPart[] = [
  ['cyl', [0.12, 0.12, 0.6], '#d9a441', [0, 0, 0], { ...METAL, rot: [Math.PI / 2] }],
  ['ring', [0.5, 0.13], '#ffd43b', [-0.28, 0, -0.32], { ...METAL, rot: [Math.PI / 2] }],
  ['ring', [0.5, 0.13], '#ffd43b', [0.28, 0, -0.32], { ...METAL, rot: [Math.PI / 2] }],
];
/** Anzeige: volle Breite ist Spannung 1, danach beginnt der rote Bereich. */
const GAUGE: readonly PropPart[] = [
  ['box', [1.5, 0.26, 0.05], '#2b2118', [0, 0, 0.03]],
  ['box', [0.22, 0.28, 0.06], '#ff3b30', [0.64, 0, 0.02], { emissive: 0.5 }],
];
const NEEDLE: readonly PropPart[] = [
  ['box', [1.4, 0.16, 0.05], '#ffd43b', [0.7, 0, -0.02], { emissive: 0.6 }],
];
/** Brett der Länge 1 entlang z, das Spiel streckt und neigt es. */
const RAMP: readonly PropPart[] = [
  ['box', [LANE - 0.4, 0.14, 1], '#4dabf7', [0, -0.05, 0], LACK],
  ['box', [0.5, 0.16, 1], '#ffffff', [0, -0.05, 0], LACK],
];
const MARK: readonly PropPart[] = [
  ['box', [LANE - 0.6, 0.03, 0.12], '#ffffff', [0, 0.05, 0], MATT],
];

interface Lane {
  readonly x: number;
  readonly toy: TransformNode;
  readonly key: TransformNode;
  readonly gauge: TransformNode;
  readonly needle: TransformNode;
  readonly goal: TransformNode;
}

class AufziehWettlauf extends KitMinigame<AufziehLogic, AufziehEvent> {
  private readonly view = new LaneView(4.2);
  private readonly lanes = new Map<Slot, Lane>();
  private ramps: NodePool<TransformNode> | null = null;
  private marks: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'aufzieh', AufziehLogic, AufziehBot);
  }

  protected async build(stage: MinigameStage, _logic: AufziehLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', TRACK, { zoom: 0.74 });
    await buildArena(stage, TRACK, { ort: 'spielzimmer', kulisse: true });
    this.ramps = await propPool(stage, 'rampe', RAMP, 16);
    this.marks = await propPool(stage, 'bahnstrich', MARK, 20);
    const count = ctx.players.length;
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const x = (index - (count - 1) / 2) * LANE;
      await stage.pace();
      const toy = buildProp(stage, 'blechtier', TOY, slot, { slotColor });
      const gauge = buildProp(stage, 'federanzeige', GAUGE, slot);
      const at = { y: 0.75, z: -0.95 };
      const bar = { x: -0.7, parent: gauge };
      this.lanes.set(slot, {
        ...{ x, toy, gauge },
        key: buildProp(stage, 'aufziehschluessel', KEY, slot, { ...at, parent: toy }),
        needle: buildProp(stage, 'federanzeige', NEEDLE, `${String(slot)}f`, bar),
        goal: buildProp(stage, 'ziellinie', goalLine(LANE - 0.4), slot, { x, hidden: true }),
      });
      const figure = await SlotFigure.create(stage, player, { badgeHeight: 1.9 });
      figure.root.scaling.scaleInPlace(SMALL);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: AufziehLogic): AufziehEvent | null {
    if (input.type !== 'press' && input.type !== 'release') return null;
    if (input.button === 'b') return logic.wind(slot, input.type === 'press');
    return input.type === 'press' ? logic.release(slot) : null;
  }

  protected override status(slot: Slot, logic: AufziehLogic) {
    const me = logic.toy(slot);
    if (!me) return undefined;
    if (me.phase === 'kaputt') return 'Feder kaputt!';
    if (me.phase === 'zieht') return me.spring > R.rattleFrom ? 'es rappelt!' : 'zieht auf';
    if (me.phase === 'steht') return me.spring > 0.3 ? 'A: loslassen' : 'B: aufziehen';
    return me.phase === 'rollt' ? 'rollt zurück' : undefined;
  }

  protected onEvent(event: AufziehEvent, fx: Sdk.MinigameFx): void {
    const at = { x: this.lanes.get(event.slot)?.x ?? 0, y: 0.8, z: this.view.at(event.slot) };
    switch (event.type) {
      case 'wind':
        fx.sound('tick', { volume: 0.5 });
        return;
      case 'rattle':
        fx.sound('buzz', { volume: 0.35, pitch: 1.4 });
        return;
      case 'break':
        fx.sound('hit', { volume: 0.8 });
        fx.burst('smoke', at);
        fx.shake(0.08);
        return;
      case 'fixed':
        fx.sound('pop', { volume: 0.4 });
        return;
      case 'go':
        fx.sound('whoosh', { volume: 0.5 });
        fx.burst('dust', { ...at, y: 0.2 });
        return;
      case 'stop':
        fx.sound('tick', { volume: 0.3, pitch: 0.7 });
        return;
      case 'back':
        fx.sound('lose', { volume: 0.35 });
        return;
      case 'finish':
        fx.sound('cheer');
        fx.burst('confetti', { ...at, y: 2 });
    }
  }

  protected sync(dt: number, logic: AufziehLogic, stage: MinigameStage): void {
    this.view.update(logic.toys, dt, stage.ctx.testMode || dt === 0);
    const [ramps, marks] = [new Set<number>(), new Set<number>()];
    for (const toy of logic.toys) {
      const lane = this.lanes.get(toy.slot);
      if (!lane) continue;
      const start = this.view.place(toy.slot, 0);
      for (let n = Math.max(0, Math.ceil((NEAR - start) / MARK_GAP)); ; n++) {
        const z = start + n * MARK_GAP;
        if (z > FAR) break;
        marks.add(n * 10 + toy.slot);
        this.marks?.acquire(n * 10 + toy.slot).position.set(lane.x, 0, z);
      }
      for (const [index, { from, to, top }] of logic.hills.entries()) {
        const height = logic.heightAt(top - 0.001);
        this.ramp(ramps, index * 20 + toy.slot, lane.x, toy.slot, [from, 0], [top, height]);
        this.ramp(ramps, index * 20 + 10 + toy.slot, lane.x, toy.slot, [top, height], [to, 0]);
      }
      this.syncOne(toy, lane, logic, dt);
    }
    this.ramps?.retain(ramps);
    this.marks?.retain(marks);
  }

  /** Ein Brett von `a` nach `b` (Strecke, Höhe), abgeschnitten am Rand der Bahn. */
  private ramp(
    live: Set<number>,
    key: number,
    x: number,
    slot: Slot,
    a: readonly [number, number],
    b: readonly [number, number],
  ): void {
    const slope = (b[1] - a[1]) / (b[0] - a[0]);
    const base = this.view.place(slot, a[0]);
    const near = Math.max(NEAR, base);
    const far = Math.min(FAR, this.view.place(slot, b[0]));
    if (far - near < 0.1) return;
    live.add(key);
    const node = this.ramps?.acquire(key);
    if (!node) return;
    const middle = (near + far) / 2;
    node.position.set(x, a[1] + (middle - base) * slope + 0.05, middle);
    node.rotation.x = -Math.atan(slope);
    node.scaling.z = (far - near) * Math.hypot(1, slope);
  }

  private syncOne(toy: Toy, lane: Lane, logic: AufziehLogic, dt: number): void {
    const { distance, phase, slot, spring } = toy;
    const figure = this.figures.get(slot);
    if (!figure) return;
    const now = logic.clock.time;
    const z = this.view.at(slot);
    const y = logic.heightAt(distance);
    const rattle = phase === 'zieht' && spring > R.rattleFrom;
    const shake = rattle ? Math.sin(now * 60) * 0.05 * (1 + (spring - R.rattleFrom) * 5) : 0;
    const broken = phase === 'kaputt' && !this.over;
    lane.toy.position.set(lane.x + shake, y + 0.06, z);
    const tilt = logic.slopeAt(distance) === 0 ? 0 : heightSlope(logic, distance);
    lane.toy.rotation.set(-Math.atan(tilt), 0, broken ? 0.35 : shake * 2);
    if (phase === 'zieht') lane.key.rotation.z += dt * 9;
    else if (phase === 'rennt') lane.key.rotation.z -= dt * 14;
    showAt(lane.goal, this.view.place(slot, R.course), NEAR, FAR);
    figure.place(lane.x + shake, z - 0.1, 0, y + 1.1);
    figure.show({ stunned: broken, moving: false, dashing: phase === 'rennt' }, dt, this.over);
    lane.gauge.setEnabled(!this.over);
    lane.gauge.position.set(lane.x, y + 0.75, z - 1.75);
    lane.needle.scaling.x = Math.max(0.02, Math.min(1.12, spring));
  }
}

/** Steigung unter dem Tier, aus zwei Höhen gemessen. */
function heightSlope(logic: AufziehLogic, at: number): number {
  return (logic.heightAt(at + 0.1) - logic.heightAt(at - 0.1)) / 0.2;
}

export const aufziehWettlauf: Sdk.MinigameModule = {
  info: INFO,
  create: () => new AufziehWettlauf(),
};
