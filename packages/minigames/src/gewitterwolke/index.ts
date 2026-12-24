/**
 * Gewitterwolke (MG-017) – Ansicht: Wiese, die Kamera folgt dem Geschehen. Die Wolke zieht der
 * Führung nach; ihr Schattenkreis zeigt, wo es einschlägt. Dunkel und roter Kreis heißt: gleich
 * kracht es. Aufgeladene Figuren tragen einen Funkenkranz, eine Marke zeigt ihr Ziel.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, polar, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  propPool,
  type KitCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { WolkenBot } from './bot.ts';
import { GEWITTERWOLKE_INFO as INFO } from './info.ts';
import { WOLKE_RULES as R, WolkenLogic, type Walker, type WolkeEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX + 0.4, halfZ: R.halfZ + 0.4 });
const FLASH = '#fff27a';
const SUN = '#ffc21f';
const CLOUD_Y = 3.6;
const MATT = { finish: 'matt', detail: 14 } as const;

/** Blümchen und dunklere Grasflecken, damit man die Bewegung der Kamera sieht. */
const MEADOW: readonly PropPart[] = Array.from({ length: 26 }, (_, n): PropPart => {
  const x = ((n * n * 1.37) % (R.halfX * 2)) - R.halfX;
  const z = ((n * 3.43) % (R.halfZ * 2)) - R.halfZ;
  if (n % 3 === 0) return ['disc', [1.7], '#7cc257', [x, 0.02, z], { detail: 18 }];
  const color = n % 3 === 1 ? '#ffffff' : '#ff9fc4';
  return ['cyl', [0.26, 0.2, 0.14], color, [x, 0.07, z], { ...MATT, detail: 6 }];
});
/** Wolke aus Kugeln; `mood` ist das Gesicht (Augen und Mund) nach vorn (−Z). */
const cloud = (color: string, face: string): readonly PropPart[] => [
  ...[
    [0, 0.25, 0, 1.9],
    [-1, 0, 0, 1.4],
    [1, 0, 0, 1.4],
    [-0.45, 0, -0.45, 1.3],
    [0.5, 0, -0.4, 1.35],
    [0, -0.05, 0.6, 1.4],
  ].map(([x = 0, y = 0, z = 0, d = 1]): PropPart => {
    return ['ball', [d, d * 0.8, d], color, [x, y, z], MATT];
  }),
  ['ball', [0.2, 0.3, 0.12], face, [-0.34, 0.12, -1.04], { detail: 8 }],
  ['ball', [0.2, 0.3, 0.12], face, [0.42, 0.12, -1.04], { detail: 8 }],
  ['box', [0.4, 0.09, 0.1], face, [0.04, -0.22, -1.06], { rot: [0, 0, 0.12] }],
];
/** Zackenblitz von der Wolke zum Boden. */
const BOLT: readonly PropPart[] = [
  ['box', [0.34, 1.3, 0.14], FLASH, [0.1, 2.6, 0], { emissive: 1, rot: [0, 0, -0.35] }],
  ['box', [0.3, 1.3, 0.14], FLASH, [0.05, 1.6, 0], { emissive: 1, rot: [0, 0, 0.5] }],
  ['box', [0.24, 1.2, 0.14], FLASH, [0, 0.6, 0], { emissive: 1, rot: [0, 0, -0.3] }],
];
/** Schattenkreis mit Einschlagradius, einmal ruhig, einmal als Warnung. */
const SHADE: readonly PropPart[] = [
  ['disc', [R.strikeRadius * 2], '#27405a', [0, 0.05, 0], { alpha: 0.35, detail: 36 }],
];
const ALARM: readonly PropPart[] = [
  ['disc', [R.strikeRadius * 2], '#e0233d', [0, 0.06, 0], { alpha: 0.45, detail: 36 }],
  ['ring', [R.strikeRadius * 2, 0.1], '#ff4d4d', [0, 0.08, 0], { emissive: 0.8, detail: 36 }],
];
const RAY: readonly PropPart[] = [
  ['ball', [0.5], SUN, [0, 0.5, 0], { emissive: 0.8, detail: 12 }],
  ...Array.from({ length: 8 }, (_, n): PropPart => {
    const { x, z } = polar((n / 8) * Math.PI * 2, 0.42);
    const rot = [0, -(n / 8) * Math.PI * 2];
    return ['box', [0.26, 0.08, 0.08], SUN, [x, 0.5, z], { emissive: 0.7, rot }];
  }),
];
/** Funkenkranz um eine aufgeladene Figur. */
const CHARGE: readonly PropPart[] = [
  ['ring', [1.5, 0.07], FLASH, [0, 0.9, 0], { emissive: 1, detail: 28 }],
  ...[0, 1, 2, 3, 4].map((n): PropPart => {
    const { x, z } = polar((n / 5) * Math.PI * 2, 0.75);
    return ['box', [0.12, 0.5, 0.06], FLASH, [x, 0.9, z], { emissive: 1, rot: [0, n, 0.5] }];
  }),
];
/** Marke in der Farbe der aufgeladenen Figur unter ihrem Ziel. */
const TARGET: readonly PropPart[] = [
  ['ring', [1.5, 0.12], SLOT_COLOR, [0, 0.1, 0], { emissive: 0.7, detail: 28 }],
];
/** Weitergeleiteter Blitz, 1 m lang entlang +Z. */
const ARC: readonly PropPart[] = [
  ['box', [0.16, 0.16, 1], FLASH, [], { emissive: 1 }],
  ['box', [0.4, 0.4, 0.96], FLASH, [], { alpha: 0.35, emissive: 0.8 }],
];
const FLASH_S = 0.22;

interface Charge {
  readonly halo: TransformNode;
  readonly target: TransformNode;
}

class Gewitterwolke extends KitMinigame<WolkenLogic, WolkeEvent> {
  private camera: KitCamera | null = null;
  private sky: Record<'calm' | 'angry' | 'shade' | 'alarm' | 'bolt' | 'arc', TransformNode> | null =
    null;
  private rays: NodePool<TransformNode> | null = null;
  private readonly charges = new Map<Slot, Charge>();
  private boltUntil = 0;
  private arcUntil = 0;

  constructor() {
    super(INFO, 'wolke', WolkenLogic, WolkenBot);
  }

  protected async build(stage: MinigameStage, _logic: WolkenLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', ARENA, { zoom: 0.92 });
    await buildArena(stage, ARENA, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('blumenwiese'), MEADOW, 'blumenwiese', 0);
    await stage.pace();
    const hidden = { hidden: true } as const;
    this.sky = {
      calm: buildProp(stage, 'wolke', cloud('#eef4fa', '#40506a'), 0),
      angry: buildProp(stage, 'gewitterwolke', cloud('#5a6478', FLASH), 0, hidden),
      shade: buildProp(stage, 'wolkenschatten', SHADE, 0),
      alarm: buildProp(stage, 'einschlagkreis', ALARM, 0, hidden),
      bolt: buildProp(stage, 'blitz', BOLT, 0, hidden),
      arc: buildProp(stage, 'blitzstrahl', ARC, 0, hidden),
    };
    this.rays = await propPool(stage, 'sonnenstrahl', RAY, R.maxRays);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      this.charges.set(slot, {
        halo: buildProp(stage, 'ladung', CHARGE, slot, hidden),
        target: buildProp(stage, 'blitzziel', TARGET, slot, { slotColor, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: WolkenLogic): WolkeEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.zap(slot) : null;
  }

  protected override status(slot: Slot, logic: WolkenLogic) {
    const who = logic.walker(slot);
    if (who && logic.isCharged(who)) return 'aufgeladen: A!';
    return logic.cloud.target === slot ? 'Wolke folgt dir' : undefined;
  }

  protected override banner(logic: WolkenLogic) {
    if (logic.cloud.phase === 'warn') return 'Gleich blitzt es!';
    return logic.clock.finale ? 'Unwetter!' : undefined;
  }

  protected onEvent(event: WolkeEvent, fx: Sdk.MinigameFx, logic: WolkenLogic): void {
    const now = logic.clock.time;
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'ray':
        return;
      case 'warn': {
        fx.sound('tick', { pitch: 0.7 });
        return;
      }
      case 'collect': {
        this.rays?.release(event.ray.id);
        fx.sound('pop', { volume: 0.5, pitch: 1.3 });
        return;
      }
      case 'strike': {
        this.boltUntil = now + FLASH_S;
        const { x, z } = event.at;
        fx.sound('hit', { pitch: 0.6 });
        fx.burst('impact', { x, y: 0.3, z }, FLASH);
        fx.shake(event.hits.length > 0 ? 0.35 : 0.15);
        for (const who of event.hits) fx.burst('smoke', { x: who.x, y: 1.3, z: who.z });
        return;
      }
      case 'zap': {
        const { from, to } = event;
        this.arcUntil = now + FLASH_S;
        const arc = this.sky?.arc;
        const [dx, dz] = [to.x - from.x, to.z - from.z];
        arc?.position.set(from.x + dx / 2, 1.1, from.z + dz / 2);
        arc?.scaling.set(1, 1, Math.max(0.2, Math.hypot(dx, dz)));
        if (arc) arc.rotation.y = Math.atan2(dx, dz);
        fx.sound('score', { pitch: 1.4 });
        fx.burst('stars', { x: to.x, y: 1.2, z: to.z }, FLASH);
        fx.shake(0.2);
      }
    }
  }

  protected sync(dt: number, logic: WolkenLogic): void {
    const now = logic.clock.time;
    const { cloud } = logic;
    const angry = cloud.phase === 'warn' && !this.over;
    const { sky } = this;
    if (sky) {
      const shiver = angry ? Math.sin(now * 45) * 0.06 : 0;
      for (const node of [sky.calm, sky.angry]) {
        node.position.set(cloud.x + shiver, CLOUD_Y + Math.sin(now * 2) * 0.12, cloud.z);
      }
      for (const node of [sky.shade, sky.alarm]) node.position.set(cloud.x, 0, cloud.z);
      if (now >= this.boltUntil) sky.bolt.position.set(cloud.x, 0, cloud.z);
      sky.calm.setEnabled(!angry);
      sky.angry.setEnabled(angry);
      sky.shade.setEnabled(!angry);
      sky.alarm.setEnabled(angry);
      sky.bolt.setEnabled(now < this.boltUntil);
      sky.arc.setEnabled(now < this.arcUntil);
    }
    for (const { id, x, z, bornAt } of logic.rays) {
      const node = this.rays?.acquire(id);
      node?.position.set(x, Math.sin(now * 3 + id) * 0.08, z);
      node?.scaling.setAll(Math.min(1, (now - bornAt) / 0.2 + 0.05));
      if (node) node.rotation.y = now * 1.5 + id;
    }
    for (const who of logic.walkers) this.syncWalker(who, logic, now, dt);
    this.camera?.follow(logic.walkers, dt);
  }

  private syncWalker(who: Walker, logic: WolkenLogic, now: number, dt: number): void {
    const figure = this.figures.get(who.slot);
    figure?.place(who.x, who.z, who.heading);
    figure?.show(walkerFigureState(who, now), dt, this.over);
    const charge = this.charges.get(who.slot);
    if (!charge) return;
    const loaded = logic.isCharged(who) && now >= who.stunUntil && !this.over;
    const goal = loaded ? logic.zapTarget(who) : null;
    charge.halo.setEnabled(loaded);
    charge.halo.position.set(who.x, Math.sin(now * 9) * 0.1, who.z);
    charge.halo.rotation.y = now * 6;
    charge.target.setEnabled(goal !== null);
    if (goal) charge.target.position.set(goal.x, 0, goal.z);
  }
}

export const gewitterwolke: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Gewitterwolke(),
};
