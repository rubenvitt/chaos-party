/**
 * Ein Liter (MG-149) – Ansicht: vier Tische mit demselben Gefäß unter einem Wasserhahn. Das Wasser ist
 * ein Stapel dünner Scheiben, die der Form des Gefäßes folgen. Marken stehen nur bei einem Viertel
 * und einem halben Liter; der Strich für den ganzen Liter erscheint erst beim Auflösen.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type PropPart,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { LiterBot } from './bot.ts';
import { EIN_LITER_INFO as INFO } from './info.ts';
import {
  fillHeight,
  LITER_RULES as R,
  LiterLogic,
  radiusAt,
  VESSELS,
  type Glass,
  type LiterEvent,
  type Vessel,
} from './logic.ts';

const BATH = arenaLayout({ form: 'eigenbereiche', zoneHalf: 2.4, gap: 0.7 });
const LACK = { finish: 'lack', detail: 20 } as const;
const MATT = { finish: 'matt', detail: 16 } as const;
const TABLE = 0.45;
/** Scheiben im Wasserstapel. */
const DISCS = 12;
const DISC_H = R.height / DISCS;

const STAND: readonly PropPart[] = [
  ['cyl', [2.7, 2.4, TABLE], '#c98b4f', [0, TABLE / 2, 0], MATT],
  ['cyl', [2.8, 2.8, 0.08], SLOT_COLOR, [0, TABLE, 0], LACK],
];
const TAP: readonly PropPart[] = [
  [
    'cyl',
    [0.24, 0.24, 1.1],
    '#adb5bd',
    [0, 0.1, 0.5],
    { ...LACK, finish: 'metall', rot: [Math.PI / 2] },
  ],
  ['cyl', [0.24, 0.3, 0.4], '#adb5bd', [0, -0.1, 0], { ...LACK, finish: 'metall' }],
  ['box', [0.8, 0.14, 0.2], '#e03131', [0, 0.32, 0.2], LACK],
  ['cyl', [0.16, 0.2, 3.7], '#adb5bd', [0, -1.7, 1.05], { ...LACK, finish: 'metall' }],
];
const STREAM: readonly PropPart[] = [
  ['cyl', [0.2, 0.2, 1], '#74c0fc', [0, 0.5, 0], { ...LACK, emissive: 0.2, detail: 8 }],
];
const WATER: readonly PropPart[] = [
  ['cyl', [2, 2, 1], '#339af0', [0, 0.5, 0], { ...LACK, emissive: 0.2 }],
];
const MARKS: readonly PropPart[] = [['box', [0.5, 0.07, 0.1], '#2b2426', [0, 0, 0], LACK]];
const HALF_MARK: readonly PropPart[] = [
  ['box', [0.85, 0.1, 0.1], '#2b2426', [0, 0, 0], LACK],
  ['ball', [0.2], '#ff7a00', [0.5, 0, 0], LACK],
];
const LITER: readonly PropPart[] = [
  ['ring', [2, 0.09], '#40c057', [0, 0, 0], { ...LACK, emissive: 0.7, detail: 28 }],
];

/** Glaswand aus vier schrägen Ringen, dazu ein Boden. */
function glassParts({ radii }: Vessel): PropPart[] {
  const height = R.height / 4;
  const wall = { finish: 'lack', detail: 20, alpha: 0.5 } as const;
  return [
    ...[0, 1, 2, 3].map((n): PropPart => {
      const [low = 0, high = 0] = [radii[n], radii[n + 1]];
      return [
        'cyl',
        [high * 2 + 0.1, low * 2 + 0.1, height],
        '#a5d8ff',
        [0, (n + 0.5) * height, 0],
        wall,
      ];
    }),
    ['ring', [radii[4] * 2 + 0.08, 0.1], '#ffffff', [0, R.height, 0], LACK],
    ['cyl', [radii[0] * 2 + 0.2, radii[0] * 2 + 0.3, 0.1], '#ffffff', [0, 0.02, 0], LACK],
  ];
}

interface Table {
  readonly x: number;
  readonly z: number;
  readonly vessels: readonly TransformNode[];
  readonly water: readonly TransformNode[];
  readonly marks: readonly TransformNode[];
  readonly stream: TransformNode;
  readonly liter: TransformNode;
}

class EinLiter extends KitMinigame<LiterLogic, LiterEvent> {
  private readonly tables = new Map<Slot, Table>();

  constructor() {
    super(INFO, 'liter', LiterLogic, LiterBot);
  }

  protected async build(stage: MinigameStage, _logic: LiterLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'schraeg', BATH, { zoom: 0.92 });
    await buildArena(stage, BATH, { ort: 'bad', players: ctx.players, kulisse: true });
    for (const [index, player] of ctx.players.entries()) {
      const { color: slotColor, slot } = player;
      const { x, z } = BATH.zones[index] ?? { x: 0, z: 0 };
      const at = { x, z, y: TABLE + 0.05 };
      const key = (n: number) => `${String(slot)}-${String(n)}`;
      await stage.pace();
      buildProp(stage, 'tisch', STAND, slot, { x, z, slotColor });
      buildProp(stage, 'hahn', TAP, slot, { x, z, y: TABLE + R.height + 0.75 });
      const vessels: TransformNode[] = [];
      for (const [n, vessel] of VESSELS.entries()) {
        await stage.pace();
        vessels.push(
          buildProp(stage, 'gefaess', glassParts(vessel), key(n), { ...at, hidden: true }),
        );
      }
      this.tables.set(slot, {
        x,
        z,
        vessels,
        water: Array.from({ length: DISCS }, (_, n) =>
          buildProp(stage, 'wasser', WATER, key(n), { ...at, hidden: true }),
        ),
        marks: [MARKS, HALF_MARK].map((parts, n) => buildProp(stage, 'marke', parts, key(n), at)),
        stream: buildProp(stage, 'strahl', STREAM, slot, { ...at, hidden: true }),
        liter: buildProp(stage, 'literstrich', LITER, slot, { ...at, hidden: true }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: LiterLogic): LiterEvent | null {
    if (input.type !== 'press' && input.type !== 'release') return null;
    return input.button === 'a' ? logic.hold(slot, input.type === 'press') : null;
  }

  protected override status(slot: Slot, logic: LiterLogic) {
    const glass = logic.glass(slot);
    return glass && logic.rounds.phase === 'loesen'
      ? `hat ${String(Math.round(glass.ml))} ml`
      : undefined;
  }

  protected override banner({ factor, rounds, shape }: LiterLogic) {
    if (rounds.phase === 'loesen') return 'So viel ist ein Liter!';
    if (rounds.phase === 'warten') return undefined;
    return factor > 1 ? `${shape.name}, zählt doppelt!` : `Ein Liter in: ${shape.name}`;
  }

  protected onEvent(event: LiterEvent, fx: Sdk.MinigameFx, logic: LiterLogic): void {
    switch (event.type) {
      case 'open':
        fx.sound('splash', { volume: 0.16, pitch: 0.8 });
        return;
      case 'brim': {
        const table = this.tables.get(event.slot);
        fx.sound('splash', { volume: 0.5 });
        fx.burst('splash', { x: table?.x ?? 0, y: TABLE + R.height, z: table?.z ?? 0 }, '#74c0fc');
        return;
      }
      case 'phase':
        if (event.phase === 'zeigen') fx.sound('pop');
        if (event.phase === 'loesen') fx.sound('buzz', { volume: 0.3 });
        return;
      case 'result': {
        const { gain, slot } = event.glass;
        if (gain < R.points * logic.factor) return;
        const table = this.tables.get(slot);
        fx.sound('coin', { volume: 0.5 });
        fx.burst(
          'confetti',
          { x: table?.x ?? 0, y: 3, z: table?.z ?? 0 },
          this.figures.get(slot)?.player.color,
        );
      }
    }
  }

  protected sync(dt: number, logic: LiterLogic): void {
    for (const glass of logic.glasses) this.syncTable(glass, logic, dt);
  }

  private syncTable(glass: Glass, logic: LiterLogic, dt: number): void {
    const table = this.tables.get(glass.slot);
    if (!table) return;
    const { rounds, shape } = logic;
    const base = TABLE + 0.05;
    const solving = rounds.phase === 'loesen' || rounds.phase === 'ende';
    const pop = rounds.phase === 'zeigen' ? Math.min(1, rounds.share(logic.clock.time) * 1.6) : 1;
    for (const [n, vessel] of table.vessels.entries()) {
      vessel.setEnabled(n === logic.vessel && rounds.phase !== 'warten');
      vessel.scaling.setAll(Math.max(0.01, pop));
    }
    const level = fillHeight(shape, glass.ml);
    for (const [n, disc] of table.water.entries()) {
      const part = Math.min(1, level * DISCS - n);
      disc.setEnabled(part > 0.02 && glass.ml > 0);
      if (part <= 0.02) continue;
      const radius = radiusAt(shape, (n + part / 2) / DISCS) * 0.97;
      disc.position.y = base + 0.06 + n * DISC_H;
      disc.scaling.set(radius, DISC_H * part, radius);
    }
    for (const [n, mark] of table.marks.entries()) {
      const height = fillHeight(shape, R.marks[n] ?? 0);
      mark.setEnabled(rounds.phase !== 'warten' && pop === 1);
      const reach = radiusAt(shape, height) + 0.3;
      mark.position.set(
        table.x + reach * 0.86,
        base + 0.06 + height * R.height,
        table.z - reach * 0.5,
      );
    }
    const goal = fillHeight(shape, R.goal);
    table.liter.setEnabled(solving);
    table.liter.position.y = base + 0.06 + goal * R.height;
    const wide = radiusAt(shape, goal) + 0.12;
    table.liter.scaling.set(wide, 1, wide);
    table.stream.setEnabled(glass.valve > 0.05 && rounds.phase === 'fragen');
    const bottom = base + 0.06 + level * R.height;
    table.stream.position.y = bottom;
    const width = 0.35 + glass.valve * 0.65;
    table.stream.scaling.set(width, TABLE + R.height + 0.5 - bottom, width);
    const figure = this.figures.get(glass.slot);
    figure?.place(table.x - 1.75, table.z - 0.7, solving ? Math.PI : 1.1 + Math.PI / 4);
    const good = solving && glass.gain >= R.points * logic.factor;
    figure?.show(
      { stunned: solving && glass.gain === 0, dashing: good, moving: false },
      dt,
      this.over,
    );
  }
}

export const einLiter: Sdk.MinigameModule = {
  info: INFO,
  create: () => new EinLiter(),
};
