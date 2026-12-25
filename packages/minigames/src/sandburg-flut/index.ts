/**
 * Sandburg-Flut (MG-182) – Ansicht: Jede Person steht vor ihrem Stück Mauer, dahinter das Meer. Ein
 * Pegel mit rotem Schwimmer zeigt, wie hoch die nächste Welle dort ankommt, Gräben schon
 * eingerechnet.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  compactPool,
  CoopMinigame,
  createCamera,
  type MinigameStage,
  type NodePool,
  type PropPart,
  SLOT_COLOR,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { SandBot } from './bot.ts';
import { SANDBURG_FLUT_INFO as INFO } from './info.ts';
import { SAND_RULES as R, SandLogic, type SandEvent, type Section } from './logic.ts';

const WIDE = 3.5;
const BEACH = arenaLayout({ form: 'eckig', halfX: 7.4, halfZ: 3.6 });
/** Höhe der höchsten Mauer in Metern. */
const TALL = 2.7;
const WALL_Z = 1.7;
const MATT = { finish: 'matt', detail: 16 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const metres = (height: number) => (Math.min(height, R.maxWall) / R.maxWall) * TALL;

const SHORE: readonly PropPart[] = [
  ['box', [16.4, 0.1, 6.6], '#f3dfa6', [0, 0.02, -0.4], MATT],
  ['box', [30, 0.16, 9], '#2f9fd6', [0, 0.02, 7.4], { ...LACK, emissive: 0.15 }],
  ['box', [30, 0.05, 0.3], '#e6f9ff', [0, 0.11, 2.95], { ...MATT, emissive: 0.4 }],
];
const PLOT: readonly PropPart[] = [
  ['box', [WIDE - 0.3, 0.04, 4.4], SLOT_COLOR, [0, 0.08, -1], { ...MATT, alpha: 0.35 }],
  [
    'cyl',
    [0.12, 0.12, TALL + 0.5],
    '#ffffff',
    [WIDE / 2 - 0.3, TALL / 2 + 0.2, WALL_Z - 0.4],
    LACK,
  ],
  ...[1, 2, 3].map((n): PropPart => {
    return [
      'box',
      [0.3, 0.05, 0.05],
      '#2b2f4a',
      [WIDE / 2 - 0.3, (n * TALL) / 3, WALL_Z - 0.48],
      MATT,
    ];
  }),
];
/** Mauer der Höhe 1 mit Zinnen, sie wird in y gestreckt. */
const WALL: readonly PropPart[] = [
  ['box', [WIDE - 0.7, 1, 0.75], '#e3bd6c', [-0.15, 0.5, 0], MATT],
];
const CREST: readonly PropPart[] = [-1.2, -0.45, 0.3, 1.05].map((x): PropPart => {
  return ['box', [0.42, 0.24, 0.75], '#f1d48c', [x - 0.08, 0.12, 0], MATT];
});
const FLOAT: readonly PropPart[] = [
  ['ball', [0.42, 0.3, 0.42], '#e8392e', [0, 0, 0], { ...LACK, emissive: 0.4 }],
  [
    'box',
    [WIDE - 0.7, 0.05, 0.05],
    '#e8392e',
    [-WIDE / 2 + 0.15, 0, 0.02],
    { ...LACK, emissive: 0.5 },
  ],
];
const TOWER: readonly PropPart[] = [
  ['cyl', [0.4, 0.5, 0.6], '#f1d48c', [0, 0.3, 0], MATT],
  ['cyl', [0, 0.52, 0.36], '#e8574d', [0, 0.78, 0], LACK],
];
const TRENCH: readonly PropPart[] = [
  ['box', [WIDE - 0.5, 0.06, 0.7], '#7a5a2e', [0, 0.1, 0], MATT],
  ['box', [WIDE - 0.7, 0.06, 0.4], '#38b6e8', [0, 0.13, 0], { ...LACK, emissive: 0.4 }],
];
const PAIL: readonly PropPart[] = [
  ['cyl', [0.62, 0.46, 0.52], SLOT_COLOR, [0, 0.26, 0], LACK],
  ['cyl', [0.66, 0.66, 0.05], '#ffffff', [0, 0.52, 0], LACK],
];
const FILL: readonly PropPart[] = [
  ['cyl', [0.54, 0.44, 0.5], '#f1d48c', [0, 0.25, 0], MATT],
  ['ball', [0.54, 0.24, 0.54], '#f1d48c', [0, 0.5, 0], MATT],
];
/** Welle der Höhe 1. */
const WAVE: readonly PropPart[] = [
  ['box', [WIDE - 0.06, 1, 1.3], '#38b6e8', [0, 0.5, 0], { ...LACK, emissive: 0.25 }],
  [
    'cyl',
    [0.44, 0.44, WIDE - 0.06],
    '#f2fcff',
    [0, 1, -0.5],
    { ...LACK, emissive: 0.4, rot: [0, 0, Math.PI / 2] },
  ],
];

interface Parts {
  readonly wall: TransformNode;
  readonly crest: TransformNode;
  readonly float: TransformNode;
  readonly trench: TransformNode;
  readonly pail: TransformNode;
  readonly fill: TransformNode;
  readonly wave: TransformNode;
}

class SandburgFlut extends CoopMinigame<SandLogic, SandEvent> {
  private readonly parts = new Map<Slot, Parts>();
  private towers: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'sandburg', SandLogic, SandBot);
  }

  protected async build(stage: MinigameStage, logic: SandLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', BEACH, { zoom: 0.76, targetY: 1 });
    await buildArena(stage, BEACH, { ort: 'teich', kulisse: false });
    buildProp(stage, 'strand', SHORE, 0);
    this.towers = await compactPool(stage, 'sandturm', TOWER, logic.sections.length * 8);
    for (const { slot, color: slotColor } of ctx.players) {
      await stage.pace();
      const [x, look] = [this.place(slot, logic), { slotColor, compact: true }];
      buildProp(stage, 'abschnitt', PLOT, slot, { ...look, x });
      this.parts.set(slot, {
        wall: buildProp(stage, 'sandmauer', WALL, slot, { x, z: WALL_Z }),
        crest: buildProp(stage, 'zinnen', CREST, slot, { ...look, x, z: WALL_Z }),
        float: buildProp(stage, 'pegel', FLOAT, slot, { ...look, x: x + WIDE / 2 - 0.3 }),
        trench: buildProp(stage, 'graben', TRENCH, slot, { ...look, x, z: WALL_Z + 0.85 }),
        pail: buildProp(stage, 'sandeimer', PAIL, slot, { ...look, x: x + 0.75, z: -1.5 }),
        fill: buildProp(stage, 'eimersand', FILL, slot, { ...look, x: x + 0.75, z: -1.5 }),
        wave: buildProp(stage, 'welle', WAVE, slot, { ...look, x }),
      });
    }
    await this.addFigures(stage, { ringRadius: 0.5 });
  }

  private place(slot: Slot, { sections }: SandLogic): number {
    return (sections.findIndex((at) => at.slot === slot) - (sections.length - 1) / 2) * WIDE;
  }

  protected input(slot: Slot, input: MinigameInput, logic: SandLogic) {
    if (input.type === 'press' && input.button === 'b') return logic.dig(slot);
    if (input.type !== 'press' && input.type !== 'release') return null;
    if (input.button !== 'a') return null;
    return input.type === 'press' ? logic.hold(slot) : logic.release(slot);
  }

  protected override status(slot: Slot, logic: SandLogic) {
    const at = logic.section(slot);
    if (!at) return undefined;
    if (at.ditch) return 'Graben offen';
    return at.wall >= logic.impact(at) ? 'Mauer hält' : 'zu niedrig!';
  }

  protected onEvent(event: SandEvent, fx: Sdk.MinigameFx, logic: SandLogic): void {
    if (event.type === 'roll') {
      fx.sound('whoosh', { volume: 0.5, pitch: 0.6 });
      return;
    }
    const at = { x: this.place(event.at.slot, logic), y: 0.8, z: WALL_Z };
    switch (event.type) {
      case 'dump': {
        fx.sound('pop', { volume: 0.4, pitch: 0.7 });
        fx.burst('dust', at, '#f1d48c');
        return;
      }
      case 'spill': {
        fx.sound('buzz', { volume: 0.3 });
        return;
      }
      case 'ditch': {
        fx.sound('whoosh', { pitch: 1.3 });
        fx.burst('dust', at, '#7a5a2e');
        return;
      }
      case 'held': {
        fx.sound('score', { volume: 0.6 });
        fx.burst('sparkle', at, '#ffe14d');
        return;
      }
      case 'flood': {
        fx.sound('splash');
        fx.burst('splash', at, '#38b6e8');
        fx.shake(0.1);
      }
    }
  }

  protected sync(dt: number, logic: SandLogic): void {
    const now = logic.clock.time;
    this.towers?.recycle();
    for (const at of logic.sections) {
      const x = this.place(at.slot, logic);
      const stunned = now < at.lostAt + 0.8;
      this.pose(at.slot, { x: x - 0.1, z: -1.5, heading: 0 }, { stunned, moving: false }, dt);
      for (let n = 0; n < at.towers; n++)
        this.towers
          ?.acquire(at.slot * 20 + n)
          .position.set(x - 1.2 + (n % 4) * 0.72, 0.1, n < 4 ? 0.7 : 0);
      this.syncSection(at, x, logic);
    }
    this.towers?.sweep();
  }

  private syncSection(at: Section, x: number, logic: SandLogic): void {
    const parts = this.parts.get(at.slot);
    if (!parts) return;
    const height = metres(at.wall);
    parts.wall.scaling.y = Math.max(0.05, height);
    parts.crest.setEnabled(height > 0.1);
    parts.crest.position.y = height;
    parts.trench.setEnabled(at.ditch);
    const load = Math.min(1, logic.load(at));
    parts.fill.setEnabled(load > 0.05 && !this.over);
    parts.fill.scaling.y = Math.max(0.05, load * 1.12);
    const { roll } = logic;
    const impact = metres(logic.impact(at));
    parts.float.position.set(x + WIDE / 2 - 0.3, impact + 0.05, WALL_Z - 0.44);
    parts.float.setEnabled(!this.over);
    parts.wave.setEnabled(roll !== null && !this.over);
    parts.wave.position.set(x, 0.05, 11 - (roll ?? 0) * (11 - WALL_Z - 1));
    parts.wave.scaling.y = Math.max(0.1, impact * (0.35 + (roll ?? 0) * 0.65));
  }
}

export const sandburgFlut: Sdk.MinigameModule = {
  info: INFO,
  create: () => new SandburgFlut(),
};
