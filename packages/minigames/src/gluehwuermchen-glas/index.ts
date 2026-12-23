/**
 * Glühwürmchen-Glas (MG-002) – Ansicht: Waldlichtung mit Verfolger-Kamera. Glühwürmchen sind
 * leuchtende Punkte mit Hof, jede Figur trägt ein Glas (Füllung wächst und leuchtet, Deckel in
 * Slot-Farbe) und hat am Rand ein Nest mit Ring in ihrer Farbe. Motten sind Grundkörper.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type KitCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { GlasBot } from './bot.ts';
import { GLUEHWUERMCHEN_GLAS_INFO as INFO } from './info.ts';
import { GLAS_RULES as R, GlasLogic, type Collector, type GlasEvent } from './logic.ts';

const ARENA = arenaLayout({ form: 'rund', radius: R.radius + 0.5 });
const GLOW = '#d9f21f';
const SOFT = { detail: 10 } as const;

const WORM: readonly PropPart[] = [
  ['ball', [0.24, 0.24, 0.34], GLOW, [], { ...SOFT, emissive: 1 }],
  ['ball', [0.75], GLOW, [], { ...SOFT, emissive: 0.8, alpha: 0.22 }],
];
const WING = { ...SOFT, finish: 'matt' } as const;
const MOTH: readonly PropPart[] = [
  ['ball', [0.24, 0.24, 0.7], '#6b5a4a', [], WING],
  ['ball', [0.8, 0.06, 0.55], '#b79f86', [-0.42, 0.08, 0.08], { ...WING, rot: [0, 0.3, 0.35] }],
  ['ball', [0.8, 0.06, 0.55], '#b79f86', [0.42, 0.08, 0.08], { ...WING, rot: [0, -0.3, -0.35] }],
  ['ball', [0.12], '#e0233d', [-0.09, 0.08, 0.34], { ...SOFT, emissive: 0.6 }],
  ['ball', [0.12], '#e0233d', [0.09, 0.08, 0.34], { ...SOFT, emissive: 0.6 }],
];
/** Nachtwiese: dunkel, damit Würmchen und volle Gläser wirklich leuchten. */
const NIGHT: readonly PropPart[] = [
  [
    'cyl',
    [R.radius * 2 + 1.2, R.radius * 2 + 1.2, 0.04],
    '#2f4d43',
    [0, 0.02, 0],
    { finish: 'matt', detail: 48 },
  ],
];
const NEST: readonly PropPart[] = [
  ['ring', [1.5, 0.42], '#8a6238', [0, 0.16, 0], { finish: 'matt', detail: 24 }],
  ['disc', [1.4], '#5b3d22', [0, 0.05, 0]],
  ['ring', [R.nestRadius * 2, 0.12], SLOT_COLOR, [0, 0.05, 0], { emissive: 0.4, detail: 32 }],
];
const JAR: readonly PropPart[] = [
  ['cyl', [0.62, 0.62, 0.72], '#dff4ff', [0, 0, 0], { alpha: 0.32, finish: 'glanz' }],
  ['ring', [0.6, 0.07], '#ffffff', [0, 0.36, 0], { detail: 24 }],
];
const FILL: readonly PropPart[] = [
  ['cyl', [0.5, 0.5, 0.62], GLOW, [0, 0.31, 0], { emissive: 0.9, alpha: 0.85 }],
];
const LID: readonly PropPart[] = [['cyl', [0.66, 0.66, 0.12], SLOT_COLOR, [], { finish: 'lack' }]];

const SOUNDS = { finale: 'buzz', lid: 'tick', catch: 'pop', bounce: 'bump', bite: 'lose' } as const;

interface Jar {
  readonly glass: TransformNode;
  readonly fill: TransformNode;
  readonly lid: TransformNode;
}

class GluehwuermchenGlas extends KitMinigame<GlasLogic, GlasEvent> {
  private camera: KitCamera | null = null;
  private worms: TransformNode[] = [];
  private moths: TransformNode[] = [];
  private readonly jars = new Map<Slot, Jar>();

  constructor() {
    super(INFO, 'glas', GlasLogic, GlasBot);
  }

  protected async build(stage: MinigameStage, logic: GlasLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', ARENA);
    await buildArena(stage, ARENA, { ort: 'wald', kulisse: true });
    buildParts(stage, stage.node('nachtwiese'), NIGHT, 'nachtwiese', 0);
    this.worms = logic.worms.map(({ id }) => buildProp(stage, 'gluehwurm', WORM, id));
    await stage.pace();
    this.moths = logic.moths.map(({ id }) => buildProp(stage, 'motte', MOTH, id));
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      const nest = logic.collector(slot)?.nest;
      if (nest) buildProp(stage, 'nest', NEST, slot, { ...nest, slotColor });
      this.figures.set(slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
      this.jars.set(slot, {
        glass: buildProp(stage, 'glas', JAR, slot),
        fill: buildProp(stage, 'glasfuellung', FILL, slot),
        lid: buildProp(stage, 'deckel', LID, slot, { slotColor }),
      });
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: GlasLogic): GlasEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.closeLid(slot) : null;
  }

  protected override status(slot: Slot, logic: GlasLogic) {
    const who = logic.collector(slot);
    return who && who.jar > 0 ? `Glas ${who.jar}/${R.capacity}` : undefined;
  }

  protected override banner(logic: GlasLogic) {
    return logic.clock.finale ? 'Schnell heim damit!' : undefined;
  }

  protected onEvent(event: GlasEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'finale') {
      fx.sound('buzz');
      return;
    }
    const { who } = event;
    const at = { x: who.x, y: 1.2, z: who.z };
    if (event.type === 'deliver') {
      fx.sound('coin', { pitch: 0.8 + event.points / 30 });
      fx.burst('sparkle', at, GLOW);
      return;
    }
    fx.sound(SOUNDS[event.type], { volume: event.type === 'catch' ? 0.5 : 0.8 });
    if (event.type === 'bite') fx.burst('smoke', at, GLOW);
  }

  protected sync(dt: number, logic: GlasLogic): void {
    const now = logic.clock.time;
    for (const worm of logic.worms) {
      const node = this.worms[worm.id];
      node?.setEnabled(logic.isOut(worm) && !this.over);
      node?.position.set(worm.x, 0.9 + Math.sin(now * 2 + worm.id) * 0.25, worm.z);
      if (node) node.rotation.y = worm.heading;
    }
    for (const moth of logic.moths) {
      const node = this.moths[moth.id];
      node?.position.set(moth.x, 1.5 + Math.sin(now * 5 + moth.id) * 0.15, moth.z);
      node?.rotation.set(0, moth.heading, Math.sin(now * 22 + moth.id) * 0.3);
    }
    for (const who of logic.collectors) {
      const figure = this.figures.get(who.slot);
      figure?.place(who.x, who.z, who.heading);
      figure?.show(walkerFigureState(who, now), dt, this.over);
      this.syncJar(who, logic);
    }
    this.camera?.follow(logic.collectors, dt);
  }

  /** Glas rechts vor der Figur; der Deckel liegt auf oder hängt an der Seite. */
  private syncJar(who: Collector, logic: GlasLogic): void {
    const jar = this.jars.get(who.slot);
    if (!jar) return;
    const side = who.heading + 0.9;
    const [x, z] = [who.x + Math.sin(side) * 0.62, who.z + Math.cos(side) * 0.62];
    jar.glass.position.set(x, 0.85, z);
    jar.fill.position.set(x, 0.52, z);
    jar.fill.scaling.y = Math.max(0.01, who.jar / R.capacity);
    jar.fill.setEnabled(who.jar > 0);
    const closed = logic.lidClosed(who);
    jar.lid.position.set(x, closed ? 1.25 : 0.6, closed ? z : z - 0.42);
    jar.lid.rotation.x = closed ? 0 : Math.PI / 2;
  }
}

export const gluehwuermchenGlas: Sdk.MinigameModule = {
  info: INFO,
  create: () => new GluehwuermchenGlas(),
};
