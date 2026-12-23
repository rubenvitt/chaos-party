/**
 * Kirschbaum-Rütteln (MG-201) – Ansicht: feste Kamera auf einen schrägen Wiesenhang. Oben hängt je
 * Bahn ein Ast mit reifenden Kirschen, Wurzeln stehen im Weg, unten sitzen die Figuren mit ihrer
 * Schüssel (Breite = Fangbreite, Schräge = Neigung, Füllung = Punkte).
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  KitMinigame,
  NodePool,
  SLOT_COLOR,
  SlotFigure,
  buildArena,
  buildParts,
  buildProp,
  createCamera,
  type MinigameStage,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { KirschBot } from './bot.ts';
import { KIRSCHBAUM_RUETTELN_INFO as INFO } from './info.ts';
import { KIRSCH_RULES as R, KirschLogic, type KirschEvent, type Picker } from './logic.ts';

const LENGTH = R.branchZ - R.endZ + 1;
const RED = '#e0233d';
const MATT = { finish: 'matt', detail: 12 } as const;
const SHINY = { finish: 'lack', detail: 10 } as const;
/** Steigung des Hangs (Höhe je Meter z); die Schüsseln stehen am Fuß auf Höhe 0,5. */
const RISE = 0.34;
const FOOT = 0.45;

/** Höhe der Hangoberfläche bei z. */
const slopeY = (z: number) => FOOT + (z - R.bowlZ) * RISE;

const CHERRY: readonly PropPart[] = [['ball', [R.cherryRadius * 2.3], RED, [], SHINY]];
const ROOT: readonly PropPart[] = [
  ['ball', [R.rootRadius * 2.3, 0.85, R.rootRadius * 2.3], '#7a5230', [0, 0.1, 0], MATT],
];
/** Schüssel mit Halbbreite 1 (x gestreckt), Rand in Slot-Farbe. */
const BOWL: readonly PropPart[] = [
  [
    'cyl',
    [2, 1.2, 0.42],
    '#ffffff',
    [0, 0, 0],
    { finish: 'lack', detail: 24, scale: [1, 1, 0.55] },
  ],
  ['cyl', [2.08, 2.08, 0.12], SLOT_COLOR, [0, 0.18, 0], { detail: 24, scale: [1, 1, 0.55] }],
];
const FILL: readonly PropPart[] = [-0.55, 0, 0.55].map((x) => {
  const at = [x, x === 0 ? 0.6 : 0.45, 0];
  return ['ball', [0.8, 0.7, 0.8], RED, at, SHINY] as const;
});
const branch = (color: string): readonly PropPart[] => [
  ['cyl', [0.22, 0.3, R.laneGap - 0.3], '#7a5230', [], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  ...[-0.75, 0.75].map((x, n): PropPart => {
    const leaf = n === 0 ? '#5fae45' : '#4f9a3a';
    return ['ball', [1.7, 0.6, 0.85], leaf, [x, 0.3, 0.1], MATT];
  }),
  ['ball', [0.36], color, [0, 0.75, 0], { finish: 'lack', emissive: 0.3 }],
];

interface Lane {
  readonly branch: TransformNode;
  readonly bowl: TransformNode;
  readonly fill: TransformNode;
  readonly ripe: readonly TransformNode[];
}

class KirschbaumRuetteln extends KitMinigame<KirschLogic, KirschEvent> {
  private readonly lanes = new Map<Slot, Lane>();
  private rolling: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'kirsch', KirschLogic, KirschBot);
  }

  protected async build(stage: MinigameStage, logic: KirschLogic, ctx: Sdk.MinigameContext) {
    const lanes = ctx.players.length;
    const arena = arenaLayout({ form: 'bahnen', lanes, laneWidth: R.laneGap, length: LENGTH + 2 });
    const back = 6 + lanes * 1.7;
    createCamera(stage, 'fest', arena, {
      position: { x: 0, y: 7.2, z: R.bowlZ - back },
      target: { x: 0, y: 1.6, z: 0.2 },
    });
    await buildArena(stage, arena, { ort: 'garten', kulisse: true });
    buildParts(stage, stage.node('hang'), hill(logic), 'hang', 0);
    for (const [index, root] of logic.roots.entries()) {
      buildProp(stage, 'wurzel', ROOT, index, { ...root, y: slopeY(root.z) });
    }
    await stage.pace();
    this.rolling = new NodePool(() => buildProp(stage, 'kirsche', CHERRY, stage.count));
    await this.rolling.warm(stage, 16);
    for (const player of ctx.players) {
      const who = logic.picker(player.slot);
      if (who) this.lanes.set(player.slot, await this.buildLane(stage, player, who));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: KirschLogic): KirschEvent | null {
    if (input.type === 'move' || input.type === 'pick') return null;
    if (input.button === 'b') logic.setReaching(slot, input.type === 'press');
    return input.type === 'press' && input.button === 'a' ? logic.shake(slot) : null;
  }

  protected override status(slot: Slot, logic: KirschLogic) {
    const who = logic.picker(slot);
    if (who && who.tilt >= R.spillFrom) return 'schwappt!';
    return who && who.ripe >= R.maxRipe ? 'Ast ist voll' : undefined;
  }

  protected override banner(logic: KirschLogic) {
    return logic.clock.finale ? 'Alle Kirschen werden reif!' : undefined;
  }

  protected onEvent(event: KirschEvent, fx: Sdk.MinigameFx): void {
    if (event.type === 'finale') {
      fx.sound('buzz');
      return;
    }
    if (event.type === 'lost') return this.rolling?.release(event.cherry.id);
    const { x } = event.who;
    if (event.type === 'catch') {
      this.rolling?.release(event.cherry.id);
      fx.sound('pop', { volume: 0.6, pitch: 1.2 });
      return;
    }
    if (event.type === 'shake') {
      fx.sound('whoosh', { volume: 0.7 });
      fx.burst('dust', { x, y: slopeY(R.branchZ) + 1.4, z: R.branchZ }, '#5fae45');
      return;
    }
    fx.sound('splash', { volume: 0.7, pitch: 1.3 });
    fx.burst('splash', { x, y: FOOT + 0.4, z: R.bowlZ }, RED);
  }

  protected sync(dt: number, logic: KirschLogic): void {
    const now = logic.clock.time;
    for (const cherry of logic.cherries) {
      const node = this.rolling?.acquire(cherry.id);
      node?.position.set(cherry.x, slopeY(cherry.z) + R.cherryRadius, cherry.z);
    }
    for (const who of logic.pickers) {
      const lane = this.lanes.get(who.slot);
      if (!lane) continue;
      const shaking = now < who.shakeUntil;
      lane.branch.rotation.z = shaking ? Math.sin(now * 45) * 0.14 : 0;
      for (const [index, node] of lane.ripe.entries()) {
        node.setEnabled(index < Math.floor(who.ripe) && !this.over);
      }
      const wide = logic.reach(who);
      const content = logic.bowl(who.slot);
      const lean = who.tilt * 0.55;
      lane.bowl.scaling.set(wide, 1, 1);
      lane.bowl.rotation.z = lean;
      lane.fill.setEnabled(content > 0);
      lane.fill.scaling.set(wide * 0.95, 0.3 + Math.min(1, content / 25) * 1.1, 1);
      lane.fill.rotation.z = lean;
      const busy = { stunned: false, dashing: shaking, moving: false };
      this.figures.get(who.slot)?.show(busy, dt, this.over);
    }
  }

  private async buildLane(
    stage: MinigameStage,
    player: Sdk.MinigamePlayer,
    { slot, x }: Picker,
  ): Promise<Lane> {
    const slotColor = player.color;
    const top = { x, y: slopeY(R.branchZ) + 1.5, z: R.branchZ };
    const ripe = Array.from({ length: R.maxRipe }, (_, n) => {
      const at = { x: x + (n - 3) * 0.38, y: top.y - 0.35 - (n % 2) * 0.2, z: top.z - 0.15 };
      return buildProp(stage, 'astkirsche', CHERRY, `${slot}-${n}`, at);
    });
    const figure = await SlotFigure.create(stage, player, { badgeHeight: 2.2 });
    figure.place(x, R.bowlZ - 1.1, 0);
    this.figures.set(slot, figure);
    const foot = { x, y: FOOT + 0.2, z: R.bowlZ - 0.2 };
    return {
      branch: buildProp(stage, 'ast', branch(slotColor), slot, top),
      bowl: buildProp(stage, 'schuessel', BOWL, slot, { ...foot, slotColor }),
      fill: buildProp(stage, 'schuesselkirschen', FILL, slot, foot),
      ripe,
    };
  }
}

/** Schräger Hang mit Grasstreifen je Bahn und Holzkanten; dahinter der Stamm. */
function hill(logic: KirschLogic): PropPart[] {
  const run = R.branchZ - R.bowlZ + 1.4;
  const middle = (R.branchZ + R.bowlZ + 1) / 2;
  const rot = [-Math.atan(RISE), 0, 0];
  const deep = run * Math.hypot(1, RISE);
  const plank = (x: number, width: number, color: string, lift: number): PropPart => {
    const at = [x, slopeY(middle) - 0.2 + lift, middle];
    return ['box', [width, 0.4, deep], color, at, { finish: 'matt', rot }];
  };
  const { halfX } = logic;
  return [
    ...logic.pickers.map(({ x }, n) => plank(x, R.laneGap, n % 2 ? '#7cc255' : '#8fd16a', 0)),
    plank(-halfX - 0.2, 0.35, '#c98b4f', 0.25),
    plank(halfX + 0.2, 0.35, '#c98b4f', 0.25),
    ['cyl', [1, 1.5, 7], '#7a5230', [0, 3.5, R.branchZ + 1.8], MATT],
  ];
}

export const kirschbaumRuetteln: Sdk.MinigameModule = {
  info: INFO,
  create: () => new KirschbaumRuetteln(),
};
