/**
 * Karottenstaffel (MG-178) – Ansicht: zwei Bahnen quer durchs Bild, an den Enden warten die Partner.
 * Der Hase duckt sich, bevor er schnappt. Ein Salatblatt über dem Kopf heißt: Locken geht jetzt.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, hopHeight, isHopping } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildEmblem,
  buildProp,
  createCamera,
  type MinigameStage,
  PairMinigame,
  type PropPart,
  sideColor,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RelayBot } from './bot.ts';
import { KAROTTENSTAFFEL_INFO as INFO } from './info.ts';
import { RELAY_RULES as R, RelayLogic, type Relay, type RelayEvent } from './logic.ts';

const BED = arenaLayout({ form: 'eckig', halfX: R.half + 1.4, halfZ: 3.1 });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;

const lane = (color: string): readonly PropPart[] => [
  ['box', [R.half * 2 + 2.2, 0.05, 1.9], '#c9935a', [0, 0.02, 0], MATT],
  ...[-1, 1].map((end): PropPart => {
    return ['box', [1.1, 0.03, 1.9], color, [end * (R.half + 0.55), 0.05, 0], MATT];
  }),
  ...Array.from({ length: 5 }, (_, n): PropPart => {
    return ['box', [0.5, 0.03, 0.1], '#e8c08a', [(n - 2) * 2.4, 0.05, 0], MATT];
  }),
];
const HURDLE: readonly PropPart[] = [
  ['box', [0.14, 0.12, 1.5], '#ffffff', [0, 0.5, 0], LACK],
  ['box', [0.15, 0.13, 0.4], '#e8574d', [0, 0.5, 0], LACK],
  ['box', [0.12, 0.5, 0.12], '#8a5a3c', [0, 0.25, 0.66], MATT],
  ['box', [0.12, 0.5, 0.12], '#8a5a3c', [0, 0.25, -0.66], MATT],
];
/** Karotte entlang x, Spitze bei +x; Bisse kürzen sie von vorn. */
const CARROT: readonly PropPart[] = [
  ['cyl', [0.12, 0.34, 1.2], '#ff8a2a', [0.6, 0, 0], { ...LACK, rot: [0, 0, -Math.PI / 2] }],
  ['ball', [0.34], '#ff8a2a', [0, 0, 0], LACK],
  ['box', [0.5, 0.08, 0.1], '#4f9a3a', [-0.3, 0.08, 0.06], { ...MATT, rot: [0, 0.3, -0.4] }],
  ['box', [0.5, 0.08, 0.1], '#4f9a3a', [-0.3, 0.08, -0.06], { ...MATT, rot: [0, -0.3, -0.2] }],
];
/** Hase, schaut nach +x. */
const HARE: readonly PropPart[] = [
  ['ball', [1, 0.72, 0.66], '#b98a5e', [0, 0.45, 0], MATT],
  ['ball', [0.52, 0.5, 0.48], '#c99a6e', [0.52, 0.78, 0], MATT],
  ['ball', [0.24], '#ffffff', [-0.52, 0.55, 0], MATT],
  ['ball', [0.14, 0.7, 0.2], '#c99a6e', [0.4, 1.25, 0.13], { ...MATT, rot: [0, 0, 0.3] }],
  ['ball', [0.14, 0.7, 0.2], '#c99a6e', [0.4, 1.25, -0.13], { ...MATT, rot: [0, 0, 0.3] }],
  ['ball', [0.1], '#2b2b3a', [0.72, 0.86, -0.16], LACK],
  ['box', [0.06, 0.16, 0.16], '#ffffff', [0.78, 0.62, 0], LACK],
];
const ALARM: readonly PropPart[] = [
  ['box', [0.16, 0.5, 0.16], '#e0233d', [0, 0.35, 0], { ...LACK, emissive: 0.7 }],
  ['ball', [0.2], '#e0233d', [0, 0, 0], { ...LACK, emissive: 0.7 }],
];
const LEAF: readonly PropPart[] = [
  ['ball', [0.62, 0.1, 0.42], '#7ccf5a', [0, 0, 0], { ...MATT, emissive: 0.3 }],
  ['box', [0.56, 0.11, 0.05], '#d9f2b4', [0, 0, 0], MATT],
];

class Karottenstaffel extends PairMinigame<RelayLogic, RelayEvent> {
  private readonly hurdles = new Map<string, TransformNode>();
  private readonly leaves = new Map<Slot, TransformNode>();
  private carrots: readonly TransformNode[] = [];
  private hare: TransformNode | null = null;
  private alarm: TransformNode | null = null;
  private flying: { node: TransformNode; from: number; at: number; lane: number } | null = null;

  constructor() {
    super(INFO, 'staffel', RelayLogic, RelayBot);
  }

  protected async build(stage: MinigameStage, logic: RelayLogic) {
    createCamera(stage, 'schraeg', BED, { zoom: 0.74, targetY: 1 });
    await buildArena(stage, BED, { ort: 'garten', kulisse: true });
    for (const side of [0, 1] as const) {
      const z = R.lanes[side];
      buildProp(stage, 'bahn', lane(sideColor(side)), side, { z, compact: true });
      buildEmblem(stage, side, { y: 0.07, z, scale: 0.7 });
      for (const at of R.hurdles) {
        const key = `${String(side)}:${String(at)}`;
        const node = buildProp(stage, 'huerde', HURDLE, key, { x: at, z, compact: true });
        this.hurdles.set(key, node);
      }
    }
    this.carrots = logic.teams.map(({ side }) =>
      buildProp(stage, 'karotte', CARROT, side, { compact: true }),
    );
    this.hare = buildProp(stage, 'hase', HARE, 0, { compact: true });
    this.alarm = buildProp(stage, 'warnung', ALARM, 0, { compact: true, hidden: true });
    for (const slot of logic.slots)
      this.leaves.set(slot, buildProp(stage, 'salatblatt', LEAF, slot, { hidden: true }));
    const node = buildProp(stage, 'lockblatt', LEAF, 0, { hidden: true, scale: 1.3 });
    this.flying = { node, from: 0, at: -9, lane: 0 };
    await this.addFigures(stage, logic, { ringRadius: 0.5 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: RelayLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x);
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: RelayLogic) {
    if (logic.runs(slot)) return 'läuft';
    return logic.leafReady(slot) ? 'kann locken' : 'wartet';
  }

  protected onEvent(event: RelayEvent, fx: Sdk.MinigameFx, logic: RelayLogic): void {
    if (event.type === 'wind') {
      fx.sound('tick', { pitch: 1.6 });
      return;
    }
    if (event.type === 'leaf') {
      fx.sound('whoosh', { pitch: 1.3 });
      const x = this.figures.get(event.slot)?.root.position.x ?? 0;
      if (this.flying)
        Object.assign(this.flying, { from: x, at: logic.clock.time, lane: event.lane });
      return;
    }
    const { side, x } = event.team;
    const z = R.lanes[side];
    switch (event.type) {
      case 'hop': {
        fx.sound('pop', { volume: 0.4, pitch: 1.2 });
        return;
      }
      case 'trip': {
        fx.sound('fall', { volume: 0.7 });
        fx.burst('dust', { x, y: 0.4, z });
        return;
      }
      case 'leap': {
        fx.sound('whoosh', { volume: 0.5 });
        return;
      }
      case 'bite': {
        fx.sound('hit', { pitch: 1.4 });
        fx.burst('impact', { x, y: 1.1, z }, '#ff8a2a');
        fx.shake(0.12);
        return;
      }
      case 'pass': {
        fx.sound('score', { pitch: 0.8 + event.points * 0.1 });
        fx.burst('confetti', { x, y: 1.3, z }, sideColor(side));
      }
    }
  }

  protected sync(dt: number, logic: RelayLogic): void {
    const now = logic.clock.time;
    for (const team of logic.teams) this.syncTeam(team, dt, logic);
    const { hare } = logic;
    const winds = hare.state === 'wind' && !this.over;
    const moved = hare.state === 'move' ? Math.max(0, (hare.until - now) / R.moveS) : 0;
    const [here, other] = hare.lane === 0 ? R.lanes : [R.lanes[1], R.lanes[0]];
    const leap = Math.sin(moved * Math.PI) * 1.2;
    const gallop = hare.state === 'run' ? Math.abs(Math.sin(now * 9)) * 0.25 : 0;
    const lunge = hare.state === 'snap' ? hare.facing * 0.5 : 0;
    this.hare?.position.set(hare.x + lunge, leap + gallop, here + (other - here) * moved);
    this.hare?.rotation.set(0, hare.facing === 1 ? 0 : Math.PI, 0);
    this.hare?.scaling.set(1, winds ? 0.62 : 1, 1);
    this.alarm?.setEnabled(winds);
    this.alarm?.position.set(hare.x, 1.7, here);
    if (!this.flying) return;
    const share = (now - this.flying.at) / 0.6;
    this.flying.node.setEnabled(share < 1 && !this.over);
    const z = this.flying.lane === 0 ? R.lanes[1] : R.lanes[0];
    const goal = this.flying.lane === 0 ? R.lanes[0] : R.lanes[1];
    const x = this.flying.from + (hare.x - this.flying.from) * share;
    this.flying.node.position.set(x, 1 + Math.sin(share * Math.PI), z + (goal - z) * share);
    this.flying.node.rotation.y = now * 9;
  }

  private syncTeam(team: Relay, dt: number, logic: RelayLogic): void {
    const now = logic.clock.time;
    const { dir, runner, side } = team;
    const z = R.lanes[side];
    const y = hopHeight(team.hop, now, 1.05);
    const trips = now < team.tripUntil;
    const moving = Math.abs(logic.stickOf(runner)) > 0.1 && !trips;
    for (const slot of logic.crews[side]) {
      const runs = slot === runner;
      // Wer wartet, steht am Ziel und schaut der Karotte entgegen.
      const at = runs
        ? { x: team.x, y, z, heading: (dir * Math.PI) / 2 }
        : { x: dir * (R.half + 0.7), z: z + 0.25, heading: (-dir * Math.PI) / 2 };
      const state = { stunned: runs && trips, dashing: runs && isHopping(team.hop, now), moving };
      this.pose(slot, at, runs ? state : { stunned: false, moving: false }, dt);
      const leaf = this.leaves.get(slot);
      const lures = !runs && logic.leafReady(slot) && logic.hare.lane === side;
      leaf?.setEnabled(lures && !this.over);
      leaf?.position.set(at.x, 2.95 + Math.sin(now * 5) * 0.08, at.z);
    }
    const carrot = this.carrots[side];
    carrot?.position.set(team.x + dir * 0.35, 1.05 + y, z - 0.35);
    if (carrot) carrot.rotation.y = dir === 1 ? 0 : Math.PI;
    carrot?.scaling.set(team.pieces / R.pieces, 1, 1);
    for (const at of R.hurdles) {
      const node = this.hurdles.get(`${String(side)}:${String(at)}`);
      if (node) node.rotation.z = team.fallen === at ? -dir * 1.4 : 0;
    }
  }
}

export const karottenstaffel: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Karottenstaffel(),
};
