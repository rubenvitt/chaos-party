/**
 * Schneeengel (MG-123) – Ansicht: verschneites Plateau, die Kamera folgt der Gruppe. Zertrampelte
 * Felder sind dunkle Tritte, ein Engel ist ein Abdruck in Slot-Farbe mit dem Slot-Symbol auf dem
 * Bauch. Vor jeder Figur zeigt ein Ring, wohin sie fällt. Logik in `logic.ts`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { walkerFigureState } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  SLOT_COLOR,
  SlotFigure,
  SlotPools,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  mergedPool,
  propPool,
  symbolPool,
  type KitCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { EngelBot } from './bot.ts';
import { SCHNEEENGEL_INFO as INFO } from './info.ts';
import {
  ENGEL_ARENA as ARENA,
  ENGEL_RULES as R,
  EngelLogic,
  SNOW,
  type EngelEvent,
} from './logic.ts';

const TOP = ARENA.surfaceY + 0.1;
const BEST = R.grades[0][1];
const MATT = { finish: 'matt', detail: 12 } as const;

const COVER: readonly PropPart[] = [
  ['box', [R.cols + 0.1, 0.12, R.rows + 0.1], '#dbe8ff', [0, TOP - 0.06, 0], { finish: 'matt' }],
];
/** Zertrampeltes Feld: vier Tritte aus einem Stück. */
const TREAD: readonly PropPart[] = [
  [-0.24, -0.26, 0.2],
  [0.2, -0.1, -0.3],
  [-0.18, 0.2, -0.2],
  [0.26, 0.3, 0.4],
].map(([x = 0, z = 0, turn = 0]): PropPart => {
  return [
    'cyl',
    [0.44, 0.44, 0.02],
    '#9db8d8',
    [x, 0, z],
    { ...MATT, scale: [0.8, 1, 1.25], rot: [0, turn] },
  ];
});
/** Abdruck eines Engels, Kopf in Fallrichtung (+Z), Flügel aus je drei Federn. */
const ANGEL: readonly PropPart[] = [
  ['cyl', [0.5, 0.5, 0.03], SLOT_COLOR, [0, 0, 0.95], MATT],
  ['cyl', [0.8, 0.8, 0.03], SLOT_COLOR, [0, 0, 0.2], { ...MATT, scale: [1, 1, 1.4] }],
  [
    'cyl',
    [1.1, 1.1, 0.03],
    SLOT_COLOR,
    [0, 0, -0.6],
    { ...MATT, detail: 3, rot: [0, -Math.PI / 2] },
  ],
  ...[-1, 1].flatMap((side) =>
    [0.75, 0.42, 0.1].map((z, n): PropPart => {
      const rot = [0, side * (0.5 - n * 0.45)];
      return [
        'box',
        [0.85 - n * 0.08, 0.03, 0.26],
        SLOT_COLOR,
        [side * 0.72, 0, z],
        { ...MATT, rot },
      ];
    }),
  ),
];
const AIM: readonly PropPart[] = [
  [
    'ring',
    [R.radius * 2, 0.08],
    SLOT_COLOR,
    [0, 0, 0],
    { finish: 'lack', emissive: 0.4, detail: 32 },
  ],
];
const CLOUD: readonly PropPart[] = [
  ...[-0.9, 0, 0.9].map((x): PropPart => {
    return ['ball', [1.5, 0.8, 1.2], '#dfe9f7', [x, x === 0 ? 0.2 : 0, 0], MATT];
  }),
];
const SHADE: readonly PropPart[] = [
  ['disc', [R.flurryRadius * 2], '#7fb2ee', [0, 0.05, 0], { alpha: 0.35, detail: 40 }],
];

class Schneeengel extends KitMinigame<EngelLogic, EngelEvent> {
  private camera: KitCamera | null = null;
  private treads: NodePool<TransformNode> | null = null;
  private angels: SlotPools | null = null;
  private marks: SlotPools | null = null;
  private clouds: NodePool<TransformNode> | null = null;
  private shades: NodePool<TransformNode> | null = null;
  private readonly aims = new Map<Slot, TransformNode>();

  constructor() {
    super(INFO, 'engel', EngelLogic, EngelBot);
  }

  protected async build(stage: MinigameStage, _logic: EngelLogic, ctx: Sdk.MinigameContext) {
    this.camera = createCamera(stage, 'verfolger', ARENA, { zoom: 0.86 });
    await buildArena(stage, ARENA, { ort: 'wald', kulisse: true });
    buildParts(stage, stage.node('schneedecke', 'schneedecke', 0), COVER, 'schneedecke', 0);
    this.treads = await mergedPool(stage, 'tritt', TREAD, 90);
    this.angels = await SlotPools.create(ctx.players, ({ color: slotColor }) =>
      mergedPool(stage, 'schneeengel', ANGEL, 6, { slotColor }),
    );
    const mark = { radius: 0.36, depth: 0.03, lying: true, color: '#ffffff' };
    this.marks = await SlotPools.create(ctx.players, (player) =>
      symbolPool(stage, 'engelzeichen', { ...player, color: mark.color }, mark, 6),
    );
    this.clouds = await propPool(stage, 'schneewolke', CLOUD, 1);
    this.shades = await propPool(stage, 'schauer', SHADE, 1);
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      this.aims.set(slot, buildProp(stage, 'fallring', AIM, slot, { slotColor }));
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: EngelLogic): EngelEvent | null {
    if (input.type === 'move') logic.setStick(slot, input.x, input.y);
    return input.type === 'press' && input.button === 'a' ? logic.lay(slot) : null;
  }

  protected override banner(logic: EngelLogic) {
    const warned = logic.flurries.hazards.some(({ phase }) => phase === 'warn');
    return warned ? 'Gleich schneit es frisch!' : undefined;
  }

  protected onEvent(event: EngelEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'flurry') {
      if (event.phase !== 'active') return;
      const { x, z } = event.hazard.shape;
      fx.sound('whoosh', { volume: 0.5, pitch: 1.3 });
      fx.burst('sparkle', { x, y: TOP + 0.6, z }, '#ffffff');
      return;
    }
    const { x, z, points } = event.angel;
    const at = { x, y: TOP + 0.3, z };
    fx.sound('fall', { volume: 0.5 });
    fx.burst('dust', at, '#ffffff');
    if (points === BEST) {
      fx.sound('coin');
      fx.burst('stars', { ...at, y: at.y + 0.8 }, this.figures.get(event.angel.slot)?.player.color);
    } else if (points === 0) fx.sound('buzz', { volume: 0.5 });
  }

  protected sync(dt: number, logic: EngelLogic): void {
    const now = logic.clock.time;
    this.camera?.follow(logic.stompers, dt);
    for (let cell = 0; cell < SNOW.size; cell++) {
      if (logic.smooth(cell)) this.treads?.release(cell);
      else if (!this.treads?.get(cell)) {
        const { x, z } = SNOW.center(cell);
        const tread = this.treads?.acquire(cell);
        tread?.position.set(x, TOP + 0.01, z);
        if (tread) tread.rotation.y = (cell % 4) * (Math.PI / 2);
      }
    }
    this.angels?.recycle();
    this.marks?.recycle();
    for (const angel of logic.angels) {
      const node = this.angels?.acquire(angel.slot, angel.id);
      // Jeder Abdruck liegt einen Hauch über dem vorigen, sonst flimmern überlappende.
      const y = TOP + 0.03 + (angel.id % 24) * 0.002;
      node?.position.set(angel.x, y, angel.z);
      if (node) node.rotation.y = angel.heading;
      this.marks?.acquire(angel.slot, angel.id)?.position.set(angel.x, y + 0.03, angel.z);
    }
    this.angels?.sweep();
    this.marks?.sweep();
    this.clouds?.recycle();
    this.shades?.recycle();
    for (const { id, shape, phase } of logic.flurries.hazards) {
      const { x, z } = shape;
      this.shades?.acquire(id).position.set(x, TOP, z);
      const sway = phase === 'warn' ? Math.sin(now * 6) * 0.25 : 0;
      this.clouds?.acquire(id).position.set(x + sway, TOP + 3.1, z + 1.4);
    }
    this.clouds?.sweep();
    this.shades?.sweep();
    for (const stomper of logic.stompers) {
      const { slot, x, z, heading } = stomper;
      const lying = now < stomper.layUntil;
      const figure = this.figures.get(slot);
      figure?.place(x, z, heading, TOP);
      figure?.show(
        { ...walkerFigureState(stomper, now), stunned: false, dashing: false },
        dt,
        this.over,
      );
      // Flach auf dem Bauch: Die Figur kippt nach vorn, bis sie wieder aufsteht.
      if (figure) figure.root.rotation.x = lying ? Math.PI / 2.2 : 0;
      const aim = this.aims.get(slot);
      const at = logic.landing(stomper);
      aim?.position.set(at.x, TOP + 0.06, at.z);
      aim?.setEnabled(!lying && !this.over);
    }
  }
}

export const schneeengel: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Schneeengel(),
};
