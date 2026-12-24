/**
 * Krümelkarussell (MG-004) – Ansicht: eine Torte als runde Insel, schräg von vorn. Sahnetupfer
 * und Tortenstücke drehen sich mit, ein Pfeilkranz über der Mitte kündigt den nächsten
 * Tempowechsel an. Wer hinunterrutscht, sitzt kurz benommen neben der Torte.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout, isMoving, polar } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  NodePool,
  SlotFigure,
  buildArena,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KarussellBot } from './bot.ts';
import { KRUEMELKARUSSELL_INFO as INFO } from './info.ts';
import { KARUSSELL_RULES as R, KarussellLogic, type KarussellEvent, type Rider } from './logic.ts';

const ARENA = arenaLayout({ form: 'insel', radius: R.radius, height: R.height });
/** Oberkante der drehenden Decke, knapp über dem Deckel der Insel. */
const TOP = R.height + 0.11;
const CREAM = '#fff6ea';
const PINK = '#ff9fc4';
const MATT = { finish: 'matt', detail: 12 } as const;

/** Drehende Tortendecke: Zuckerguss, acht Schnittlinien, Sahnetupfer am Rand, Mittelstück. */
const CAKE: readonly PropPart[] = [
  ['cyl', [R.radius * 2, R.radius * 2, 0.08], PINK, [0, 0, 0], { finish: 'matt', detail: 48 }],
  ...[0, 1, 2, 3].map((n): PropPart => {
    return ['box', [R.radius * 1.96, 0.03, 0.14], CREAM, [0, 0.05, 0], { rot: [0, n * 0.785] }];
  }),
  ...Array.from({ length: 16 }, (_, n): PropPart => {
    const { x, z } = polar((n / 16) * Math.PI * 2, R.radius - 0.05);
    return ['ball', [0.55, 0.4, 0.55], n % 4 === 0 ? '#e0233d' : CREAM, [x, 0.06, z], MATT];
  }),
];
const CRUMB: readonly PropPart[] = [
  ['box', [0.42, 0.3, 0.36], '#c98148', [0, 0.17, 0], { finish: 'matt', rot: [0.2, 0.5, 0.1] }],
  ['box', [0.2, 0.18, 0.2], '#e8b06a', [0.18, 0.3, 0.05], { finish: 'matt', rot: [0.4, 0, 0.3] }],
];
const CHERRY: readonly PropPart[] = [
  ['ball', [0.62], '#e0233d', [0, 0.31, 0], { finish: 'lack', detail: 14, emissive: 0.15 }],
  ['cyl', [0.05, 0.05, 0.45], '#4f9a3a', [0.06, 0.75, 0], { ...MATT, rot: [0, 0, -0.3] }],
];
/** Pfeilkranz: drei Bogenpfeile, Spitzen gegen den Uhrzeigersinn (negatives scaling.x dreht um). */
const ARROWS = [0, 1, 2].flatMap((n): PropPart[] => {
  const turn = (n / 3) * Math.PI * 2;
  const [shaft, tip] = [polar(turn, 1.5), polar(turn + 0.5, 1.5)];
  const look = { emissive: 0.6 } as const;
  return [
    ['box', [0.3, 0.12, 1.1], '#ffd43b', [shaft.x, 0, shaft.z], { ...look, rot: [0, -turn] }],
    [
      'cyl',
      [0, 0.85, 0.75],
      '#ffd43b',
      [tip.x, 0, tip.z],
      { ...look, detail: 3, rot: [Math.PI / 2, -turn - 0.5, 0], scale: [1, 1, 0.3] },
    ],
  ];
});

class Kruemelkarussell extends KitMinigame<KarussellLogic, KarussellEvent> {
  private cake: TransformNode | null = null;
  private arrows: TransformNode | null = null;
  private pools: Record<'crumb' | 'cherry', NodePool<TransformNode>> | null = null;
  /** Wo die Figur neben der Torte landet, je Slot. */
  private readonly landing = new Map<Slot, { x: number; z: number }>();

  constructor() {
    super(INFO, 'karussell', KarussellLogic, KarussellBot);
  }

  protected async build(stage: MinigameStage, _logic: KarussellLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', ARENA, { zoom: 0.92 });
    await buildArena(stage, ARENA, { ort: 'kueche', kulisse: true });
    this.cake = buildProp(stage, 'torte', CAKE, 0, { y: TOP - 0.04 });
    await stage.pace();
    this.arrows = buildProp(stage, 'drehpfeile', ARROWS, 0, { y: R.height + 2.6, hidden: true });
    this.pools = {
      crumb: new NodePool(() => buildProp(stage, 'kruemel', CRUMB, stage.count)),
      cherry: new NodePool(() => buildProp(stage, 'kirsche', CHERRY, stage.count)),
    };
    await this.pools.crumb.warm(stage, 14);
    await this.pools.cherry.warm(stage, 4);
    for (const player of ctx.players) {
      this.figures.set(player.slot, await SlotFigure.create(stage, player, { ringRadius: 0.5 }));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KarussellLogic): null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return null;
  }

  protected override status(slot: Slot, logic: KarussellLogic) {
    const rider = logic.rider(slot);
    return rider && logic.isOut(rider) ? 'runtergefallen' : undefined;
  }

  protected override banner(logic: KarussellLogic) {
    if (logic.announced === null) return undefined;
    if (logic.clock.finale) return 'Schleudergang!';
    return Math.sign(logic.announced) === Math.sign(logic.omega) ? 'Neues Tempo!' : 'Andersrum!';
  }

  protected onEvent(event: KarussellEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'finale': {
        fx.sound('buzz');
        return;
      }
      case 'warn': {
        fx.sound('tick', { pitch: 1.4 });
        return;
      }
      case 'spawn':
        return;
      case 'collect': {
        const { cherry, x, z } = event.crumb;
        fx.sound(cherry ? 'score' : 'pop', { volume: cherry ? 1 : 0.5 });
        if (cherry) fx.burst('sparkle', { x, y: TOP + 0.6, z }, '#e0233d');
        break;
      }
      case 'fall': {
        const { slot, x, z } = event.who;
        const out = (R.radius + 1.3) / Math.max(0.1, Math.hypot(x, z));
        this.landing.set(slot, { x: x * out, z: z * out });
        fx.sound('fall');
        fx.burst('dust', { x: x * out, y: 0.4, z: z * out });
        return;
      }
      case 'lost':
        break;
    }
    this.pools?.[event.crumb.cherry ? 'cherry' : 'crumb'].release(event.crumb.id);
  }

  protected sync(dt: number, logic: KarussellLogic): void {
    const now = logic.clock.time;
    // Babylon dreht um y im Uhrzeigersinn: Winkel in x/z negativ übernehmen.
    if (this.cake) this.cake.rotation.y = -logic.angle;
    const next = logic.announced;
    this.arrows?.setEnabled(next !== null && !this.over);
    if (this.arrows && next !== null) {
      this.arrows.scaling.set(1, 1, Math.sign(next));
      this.arrows.rotation.y = -now * 3 * Math.sign(next);
    }
    for (const crumb of logic.crumbs) {
      const node = this.pools?.[crumb.cherry ? 'cherry' : 'crumb'].acquire(crumb.id);
      node?.position.set(crumb.x, TOP, crumb.z);
      if (node) node.rotation.y = crumb.id - logic.angle;
      node?.scaling.setAll(Math.min(1, (now - crumb.bornAt) / 0.2 + 0.05));
    }
    for (const rider of logic.riders) this.syncRider(rider, logic, dt);
  }

  private syncRider(rider: Rider, logic: KarussellLogic, dt: number): void {
    const figure = this.figures.get(rider.slot);
    const out = logic.isOut(rider);
    const spot = out ? this.landing.get(rider.slot) : undefined;
    const { x, z } = spot ?? rider;
    figure?.place(x, z, rider.heading, spot ? 0 : TOP);
    figure?.show({ stunned: out, moving: isMoving(rider) }, dt, this.over);
  }
}

export const kruemelkarussell: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Kruemelkarussell(),
};
