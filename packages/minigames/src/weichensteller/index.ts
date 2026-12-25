/**
 * Weichensteller (MG-187) – Ansicht von oben: eine Strecke quer durchs Spielzimmer, unter jeder
 * Weiche ein Bahnhof. Züge tragen Farbe und Zeichen der Person, der goldene trägt eine Krone.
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
  SlotPools,
  symbolPool,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { RailBot } from './bot.ts';
import { WEICHENSTELLER_INFO as INFO } from './info.ts';
import { RAIL_RULES as R, RailLogic, type Junction, type RailEvent } from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: 8.8, halfZ: 3.7 });
const MATT = { finish: 'matt', detail: 14 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;
const [TRACK_Z, STATION_Z, STAND_Z] = [1.3, -1.1, -2.7];

const sleepers = (count: number, gap: number, wide: readonly number[], at: readonly number[]) =>
  Array.from({ length: count }, (_, n): PropPart => {
    const along = (n - (count - 1) / 2) * gap;
    const [x = 0, z = 0, turned = 0] = at;
    const spot = turned ? [x, 0.05, z + along] : [x + along, 0.05, z];
    return ['box', wide, '#a8683a', spot, MATT];
  });
const TRACK: readonly PropPart[] = [
  ...sleepers(27, 0.66, [0.26, 0.06, 1.1], [0, TRACK_Z]),
  ['box', [17.6, 0.08, 0.1], '#8c97a8', [0, 0.12, TRACK_Z - 0.33], LACK],
  ['box', [17.6, 0.08, 0.1], '#8c97a8', [0, 0.12, TRACK_Z + 0.33], LACK],
];
const TUNNEL: readonly PropPart[] = [
  ['box', [1.5, 1.5, 2.2], '#4dabf7', [0.4, 0.75, 0], LACK],
  ['box', [0.1, 1.05, 1.2], '#2b2f4a', [-0.38, 0.55, 0], MATT],
  ['box', [1.7, 0.2, 2.4], '#ffd43b', [0.4, 1.55, 0], LACK],
];
const SIDING: readonly PropPart[] = [
  ...sleepers(4, 0.6, [1.1, 0.06, 0.24], [0, 0.05, 1]),
  ['box', [0.1, 0.08, 2.4], '#8c97a8', [-0.33, 0.12, 0], LACK],
  ['box', [0.1, 0.08, 2.4], '#8c97a8', [0.33, 0.12, 0], LACK],
  ['box', [2.1, 0.12, 0.8], '#fffaf0', [0, 0.06, STATION_Z - 0.75], MATT],
];
/** Pfeil auf dem Gleis: geradeaus oder abbiegen. */
const arrow = (color: string): readonly PropPart[] => [
  ['box', [0.24, 0.1, 0.8], color, [0, 0.22, 0], { ...LACK, emissive: 0.5 }],
  ['box', [0.24, 0.1, 0.55], color, [-0.15, 0.22, 0.3], { ...LACK, emissive: 0.5, rot: [0, 0.8] }],
  ['box', [0.24, 0.1, 0.55], color, [0.15, 0.22, 0.3], { ...LACK, emissive: 0.5, rot: [0, -0.8] }],
];
const CLOSED: readonly PropPart[] = [
  ['box', [1.15, 0.12, 0.26], '#e8392e', [0, 0.24, 0], { ...LACK, emissive: 0.5, rot: [0, 0.78] }],
  ['box', [1.15, 0.12, 0.26], '#e8392e', [0, 0.24, 0], { ...LACK, emissive: 0.5, rot: [0, -0.78] }],
];
/** Lok, fährt in Richtung +z. */
const engine = (color: string): readonly PropPart[] => [
  ['box', [0.86, 0.34, 1.35], color, [0, 0.36, 0], LACK],
  ['cyl', [0.62, 0.62, 0.7], color, [0, 0.68, 0.26], { ...LACK, rot: [Math.PI / 2] }],
  ['box', [0.86, 0.5, 0.5], color, [0, 0.74, -0.42], LACK],
  ['cyl', [0.3, 0.2, 0.36], '#2b2f4a', [0, 1.02, 0.42], MATT],
  ['box', [1, 0.2, 0.26], '#2b2f4a', [0, 0.18, 0.4], MATT],
  ['box', [1, 0.2, 0.26], '#2b2f4a', [0, 0.18, -0.4], MATT],
];
const GOLD: readonly PropPart[] = [
  ...engine('#ffc21f'),
  ...[-0.24, 0, 0.24].map((x): PropPart => {
    return [
      'cyl',
      [0, 0.26, 0.42],
      '#fff3a0',
      [x, 1.2, -0.42],
      { ...LACK, emissive: 0.6, detail: 8 },
    ];
  }),
];

class Weichensteller extends CoopMinigame<RailLogic, RailEvent> {
  private engines: SlotPools | null = null;
  private signs: SlotPools | null = null;
  private golden: NodePool<TransformNode> | null = null;
  private straight: NodePool<TransformNode> | null = null;
  private turning: NodePool<TransformNode> | null = null;
  private jams: NodePool<TransformNode> | null = null;

  constructor() {
    super(INFO, 'weiche', RailLogic, RailBot);
  }

  protected async build(stage: MinigameStage, logic: RailLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ROOM, { zoom: 0.62 });
    await buildArena(stage, ROOM, { ort: 'spielzimmer', kulisse: false });
    buildProp(stage, 'gleis', TRACK, 0, { compact: true });
    buildProp(stage, 'tunnel', TUNNEL, 0, { x: R.tunnel, z: TRACK_Z, compact: true });
    const sidings = await compactPool(stage, 'bahnhof', SIDING, logic.junctions.length);
    for (const { place, x } of logic.junctions) sidings.acquire(place).position.set(x, 0, 0);
    this.engines = await SlotPools.create(ctx.players, ({ color: slotColor }) =>
      compactPool(stage, 'lok', engine(SLOT_COLOR), 4, { slotColor }),
    );
    const look = { radius: 0.42, depth: 0.12, lying: true, emissive: 0.7 };
    this.signs = await SlotPools.create(ctx.players, (player) =>
      symbolPool(stage, 'lokzeichen', { ...player, color: '#ffffff' }, look, 4),
    );
    this.golden = await compactPool(stage, 'goldlok', GOLD, 2);
    this.straight = await compactPool(stage, 'weiche-zu', arrow('#ffffff'), 4);
    this.turning = await compactPool(stage, 'weiche-offen', arrow('#2fb344'), 4);
    this.jams = await compactPool(stage, 'bahnhof-voll', CLOSED, 4);
    await this.addFigures(stage, { ringRadius: 0.6 });
  }

  protected input(slot: Slot, input: MinigameInput, logic: RailLogic) {
    return input.type === 'press' && input.button === 'a' ? logic.press(slot) : null;
  }

  protected override status(slot: Slot, logic: RailLogic) {
    const at = logic.junction(slot);
    if (!at) return undefined;
    if (logic.clock.time < at.jamUntil) return 'Bahnhof voll!';
    return at.open ? 'Weiche offen' : undefined;
  }

  protected onEvent(event: RailEvent, fx: Sdk.MinigameFx): void {
    const at = 'at' in event ? { x: event.at.x, y: 0.7, z: STATION_Z } : { x: 0, y: 1, z: 0 };
    switch (event.type) {
      case 'flip': {
        fx.sound('tick', { pitch: event.at.open ? 1.4 : 0.9 });
        return;
      }
      case 'jammed': {
        fx.sound('buzz', { volume: 0.4 });
        return;
      }
      case 'own': {
        fx.sound('score');
        fx.burst('sparkle', at, '#ffe14d');
        return;
      }
      case 'foreign': {
        fx.sound('bump', { volume: 0.6 });
        fx.burst('smoke', at);
        return;
      }
      case 'gold': {
        fx.sound('coin');
        fx.burst('confetti', at, '#ffc21f');
        return;
      }
      case 'through': {
        if (event.train.owner !== null) return;
        fx.sound('cheer', { volume: 0.5 });
        fx.burst('sparkle', { x: R.tunnel, y: 1.4, z: TRACK_Z }, '#ffc21f');
        return;
      }
      case 'swap': {
        fx.sound('whoosh');
      }
    }
  }

  protected sync(dt: number, logic: RailLogic): void {
    const now = logic.clock.time;
    const pools = [this.engines, this.signs, this.golden, this.straight, this.turning, this.jams];
    for (const pool of pools) pool?.recycle();
    for (const { id, owner, x } of logic.trains) this.drive(id, owner, x, TRACK_Z, Math.PI / 2);
    for (const { at, id, owner, place } of logic.parked) {
      const share = Math.min(1, (now - at) / R.sidingS);
      const x = logic.junctions[place]?.x ?? 0;
      const curve = Math.min(1, share * 2.5);
      const z = TRACK_Z + (STATION_Z - TRACK_Z) * share;
      this.drive(id, owner, x, z, Math.PI / 2 + (curve * Math.PI) / 2);
    }
    for (const at of logic.junctions) this.syncJunction(at, now, dt);
    for (const pool of pools) pool?.sweep();
  }

  private drive(id: number, owner: Slot | null, x: number, z: number, turn: number): void {
    const node = owner === null ? this.golden?.acquire(id) : this.engines?.acquire(owner, id);
    node?.position.set(x, 0.1, z);
    node?.rotation.set(0, turn, 0);
    if (owner !== null) this.signs?.acquire(owner, id)?.position.set(x, 1.32, z);
  }

  private syncJunction(
    { jamUntil, open, place, slot, x }: Junction,
    now: number,
    dt: number,
  ): void {
    this.pose(slot, { x, z: STAND_Z, heading: 0 }, { stunned: false, moving: false }, dt);
    if (now < jamUntil) this.jams?.acquire(place).position.set(x, 0.05, STATION_Z - 0.2);
    const node = (open ? this.turning : this.straight)?.acquire(place);
    node?.position.set(x, 0.05, TRACK_Z);
    node?.rotation.set(0, open ? Math.PI * 0.82 : Math.PI / 2, 0);
  }
}

export const weichensteller: Sdk.MinigameModule = {
  info: INFO,
  create: () => new Weichensteller(),
};
