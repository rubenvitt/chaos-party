/**
 * Vogelscheuche (MG-162) – Ansicht: Maisfeld von vorn. Ein Blickstrahl zeigt, welche Krähe die
 * Vogelscheuche gerade festhält, der orange Ring, wie weit ihr „Buh“ reicht.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, distance, isMoving } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  createCamera,
  mergedPool,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
  SoloMinigame,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { ScareBot } from './bot.ts';
import { VOGELSCHEUCHE_INFO as INFO } from './info.ts';
import { SCARE_RULES as R, ScareLogic, type Bird, type ScareEvent } from './logic.ts';

const FIELD = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const CROW = 0.72;

const ROWS: readonly PropPart[] = [-3, -1.5, 0, 1.5, 3].map((z): PropPart => {
  return ['box', [R.halfX * 2 - 0.4, 0.05, 0.7], '#b98c4f', [0, 0.03, z], MATT];
});
const PLANT: readonly PropPart[] = [
  ['cyl', [0.1, 0.16, 1.5], '#4f9a3a', [0, 0.75, 0], MATT],
  ['box', [1.1, 0.05, 0.22], '#6fbf4a', [0, 0.55, 0], { ...MATT, rot: [0, 0.5, 0.25] }],
  ['box', [1.1, 0.05, 0.22], '#6fbf4a', [0, 0.8, 0], { ...MATT, rot: [0, -0.8, -0.25] }],
  ['disc', [R.reach * 2], '#8a6a3a', [0, 0.07, 0], { ...MATT, detail: 24 }],
];
const COB: readonly PropPart[] = [
  ['ball', [0.26, 0.4, 0.26], '#ffd43b', [0, 0, 0], { ...LACK, emissive: 0.35 }],
];
/** Stange, Hut und Stroh der Vogelscheuche. */
const STRAW: readonly PropPart[] = [
  ['cyl', [0.12, 0.12, 2.2], '#8a5a3c', [0, 1, -0.25], MATT],
  ['box', [2.3, 0.12, 0.12], '#8a5a3c', [0, 1.35, -0.25], MATT],
  ['cyl', [1.5, 1.5, 0.08], '#e0b050', [0, 2.12, 0], { ...MATT, detail: 24 }],
  ['cyl', [0.4, 0.8, 0.6], '#e0b050', [0, 2.4, 0], { ...MATT, detail: 24 }],
  ['cyl', [0.82, 0.82, 0.14], SLOT_COLOR, [0, 2.22, 0], { ...LACK, detail: 24 }],
  ['ball', [0.34], '#f2d27a', [-1.15, 1.35, -0.25], MATT],
  ['ball', [0.34], '#f2d27a', [1.15, 1.35, -0.25], MATT],
];
const WINGS: readonly PropPart[] = [
  ['ball', [0.9, 0.16, 0.6], '#2f3142', [-0.62, 0.8, -0.1], { ...LACK, rot: [0, 0.3, 0.4] }],
  ['ball', [0.9, 0.16, 0.6], '#2f3142', [0.62, 0.8, -0.1], { ...LACK, rot: [0, -0.3, -0.4] }],
  ['cyl', [0, 0.24, 0.45], '#ff9a3c', [0, 1.05, 0.55], { ...LACK, rot: [Math.PI / 2] }],
];
const CIRCLE: readonly PropPart[] = [
  ['ring', [R.boo * 2, 0.1], '#ff9a3c', [0, 0.1, 0], { ...LACK, detail: 40, emissive: 0.6 }],
];
/** Blickstrahl, eine Einheit lang nach +z. */
const RAY: readonly PropPart[] = [
  ['box', [0.13, 0.05, 1], '#ff4d4d', [0, 0, 0.5], { emissive: 0.8, alpha: 0.75 }],
];
const ICE: readonly PropPart[] = [
  ['ring', [1.5, 0.16], '#ff4d4d', [0, 0.12, 0], { ...LACK, detail: 28, emissive: 0.7 }],
];

class Vogelscheuche extends SoloMinigame<ScareLogic, ScareEvent> {
  private readonly nodes = new Map<'stroh' | 'kreis' | 'starr', TransformNode>();
  private readonly wings = new Map<Slot, TransformNode>();
  private readonly rays = new Map<Slot, TransformNode>();
  private cobs: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'scheuche', ScareLogic, ScareBot);
  }

  protected async build(stage: MinigameStage, logic: ScareLogic, ctx: Sdk.MinigameContext) {
    const position = { x: 0, y: 10.5, z: -11.2 };
    createCamera(stage, 'fest', FIELD, { position, target: { x: 0, y: 0.3, z: -0.3 } });
    await buildArena(stage, FIELD, { ort: 'garten', kulisse: true });
    buildProp(stage, 'ackerfurche', ROWS, 0, { compact: true });
    const plants = await compactPool(stage, 'maispflanze', PLANT, R.corn.length);
    for (const { id, x, z } of logic.corn) plants.acquire(id).position.set(x, 0, z);
    this.cobs = await mergedPool(stage, 'maiskolben', COB, R.corn.length * R.grains);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const solo = logic.isSolo(slot);
      await stage.pace();
      if (solo) {
        this.nodes.set(
          'stroh',
          buildProp(stage, 'scheuche', STRAW, slot, { slotColor, compact: true }),
        );
        this.nodes.set('kreis', buildProp(stage, 'buhkreis', CIRCLE, slot, { hidden: true }));
        this.nodes.set('starr', buildProp(stage, 'starre', ICE, slot, { hidden: true }));
      } else {
        const look = { scale: 1, compact: true };
        this.wings.set(slot, buildProp(stage, 'kraehe', WINGS, slot, look));
        this.rays.set(slot, buildProp(stage, 'blick', RAY, slot, { hidden: true }));
      }
      const badgeHeight = solo ? 3.1 : 2.1;
      const figure = await SlotFigure.create(stage, player, { ringRadius: 0.5, badgeHeight });
      if (!solo) figure.root.scaling.scaleInPlace(CROW);
      this.figures.set(slot, figure);
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: ScareLogic) {
    if (input.type === 'move') return logic.setStick(slot, input.x, input.y);
    if (input.type === 'pick' || input.button !== 'a') return null;
    return input.type === 'press' ? logic.press(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: ScareLogic) {
    const bird = logic.bird(slot);
    if (!bird) {
      if (logic.watched) return 'stocksteif';
      return logic.clock.time >= logic.booReadyAt ? 'Buh ist bereit' : undefined;
    }
    if (logic.isAway(bird)) return 'aufgescheucht!';
    if (bird.pecking) return 'pickt';
    if (logic.dozes(bird)) return 'nickt ein';
    return logic.sees(bird) ? 'schaut hin' : undefined;
  }

  protected onEvent(event: ScareEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'grain': {
        fx.sound('pop', { volume: 0.35, pitch: 1.4 });
        fx.burst('sparkle', { x: event.corn.x, y: 1, z: event.corn.z }, '#ffd43b');
        return;
      }
      case 'boo': {
        fx.sound('buzz', { pitch: 0.6 });
        fx.burst('smoke', { x: event.at.x, y: 1, z: event.at.z }, '#ff9a3c');
        fx.shake(0.12);
        return;
      }
      case 'scared': {
        fx.sound('hit', { pitch: 1.2 });
        fx.burst('dust', { x: event.who.x, y: 0.8, z: event.who.z }, '#2f3142');
        return;
      }
      case 'back': {
        fx.sound('whoosh', { volume: 0.25, pitch: 1.4 });
      }
    }
  }

  protected sync(dt: number, logic: ScareLogic): void {
    const live = new Set<number>();
    for (const corn of logic.corn) {
      for (let n = 0; n < corn.grains; n++) {
        const key = corn.id * 10 + n;
        const angle = (n / R.grains) * Math.PI * 2;
        live.add(key);
        const cob = this.cobs?.acquire(key);
        cob?.position.set(
          corn.x + Math.cos(angle) * 0.32,
          0.75 + (n % 3) * 0.3,
          corn.z + Math.sin(angle) * 0.32,
        );
      }
    }
    this.cobs?.retain(live);
    const { scarecrow: who } = logic;
    const facing = this.over ? Math.PI : who.heading;
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, who.z, facing);
    const stiff = logic.watched && !this.over;
    figure?.show({ stunned: false, moving: !stiff && isMoving(who) }, dt, this.over);
    for (const node of this.nodes.values()) node.position.set(who.x, 0, who.z);
    const straw = this.nodes.get('stroh');
    if (straw) straw.rotation.y = facing;
    this.nodes.get('starr')?.setEnabled(stiff);
    this.nodes.get('kreis')?.setEnabled(!this.over && logic.clock.time >= logic.booReadyAt);
    for (const bird of logic.birds) this.syncBird(bird, dt, logic);
  }

  private syncBird(bird: Bird, dt: number, logic: ScareLogic): void {
    const { slot, x, z } = bird;
    const now = logic.clock.time;
    const away = logic.isAway(bird) && !this.over;
    const lift = away
      ? 1.2 + Math.sin(Math.min(1, (bird.awayUntil - now) / R.flyS) * Math.PI) * 2
      : 0;
    const heading = this.over ? Math.PI : bird.heading;
    const figure = this.figures.get(slot);
    figure?.place(x, z, heading, lift);
    figure?.show({ stunned: away, moving: isMoving(bird) }, dt, this.over);
    // Pickt: Der ganze Vogel nickt nach vorn. Eingenickt hängt er vornüber.
    const pecks = bird.pecking ? 0.35 + Math.sin(now * 14) * 0.2 : 0;
    const nod = this.over ? 0 : logic.dozes(bird) ? 0.45 + Math.sin(now * 2) * 0.08 : pecks;
    if (figure) figure.root.rotation.x = nod;
    const wings = this.wings.get(slot);
    wings?.position.set(x, lift, z);
    wings?.rotation.set(nod, heading, away ? Math.sin(now * 25) * 0.25 : 0);
    const ray = this.rays.get(slot);
    const sees = logic.sees(bird) && !this.over;
    ray?.setEnabled(sees);
    if (!ray || !sees) return;
    const to = logic.scarecrow;
    ray.position.set(x, 1, z);
    ray.rotation.y = Math.atan2(to.x - x, to.z - z);
    ray.scaling.z = distance(bird, to);
  }
}

export const vogelscheuche: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Vogelscheuche(),
};
