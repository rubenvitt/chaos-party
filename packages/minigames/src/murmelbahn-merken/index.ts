/**
 * Murmelbahn-Merken (MG-211) – Ansicht: ein stehendes Murmelbrett im Spielzimmer, davor schauen alle
 * hinauf. Offen sieht man Sterne, Löcher und die Schilder an den Gläsern, zugedeckt sind überall
 * gleiche Holzdeckel. Überrollte Stellen gehen wieder auf.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  buildSlotPlate,
  createCamera,
  KitMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
  propPool,
  SLOT_COLOR,
  SlotFigure,
} from '@chaos-party/minigame-kit/babylon';
import type { MinigameInput, Slot } from '@chaos-party/minigame-sdk';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { MurmelBot } from './bot.ts';
import { MURMELBAHN_MERKEN_INFO as INFO } from './info.ts';
import {
  cell,
  columns,
  MURMEL_RULES as R,
  MurmelLogic,
  type Fixture,
  type Marble,
  type MurmelEvent,
} from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: 7, halfZ: 2.6 });
const LACK = { finish: 'lack', detail: 16 } as const;
const MATT = { finish: 'matt', detail: 12 } as const;
const UP = Math.PI / 2;
/** Spaltenbreite, Reihenhöhe, Höhe der obersten Reihe und Tiefe der Murmeln (m). */
const COL = 1.08;
const ROW = 1;
const TOP = 9.5;
const FACE = 0.3;
const GLASS_Y = TOP - R.rows * ROW - 0.75;

const BOARD: readonly PropPart[] = [
  ['box', [12.6, 7.2, 0.3], '#2f6f8f', [0, 6.4, 0.7], { finish: 'matt' }],
  ['box', [13.1, 0.35, 0.6], '#ffb347', [0, 10.15, 0.6], LACK],
  ['box', [0.35, 7.6, 0.6], '#ffb347', [-6.4, 6.5, 0.6], LACK],
  ['box', [0.35, 7.6, 0.6], '#ffb347', [6.4, 6.5, 0.6], LACK],
  ['box', [0.5, 3, 0.4], '#c98b4f', [-5.6, 1.3, 0.8], MATT],
  ['box', [0.5, 3, 0.4], '#c98b4f', [5.6, 1.3, 0.8], MATT],
];
/** Deckel einer Weiche; darunter kann etwas liegen. */
const LID: readonly PropPart[] = [
  ['cyl', [0.62, 0.62, 0.14], '#e9c48f', [0, 0, 0], { ...MATT, rot: [UP] }],
];
const STAR: readonly PropPart[] = [
  [
    'cyl',
    [0.86, 0.86, 0.14],
    '#ffd43b',
    [0, 0, 0],
    { ...LACK, rot: [UP], detail: 3, emissive: 0.5 },
  ],
  [
    'cyl',
    [0.86, 0.86, 0.13],
    '#ffd43b',
    [0, 0, -0.01],
    { ...LACK, rot: [UP, 0, Math.PI], detail: 3, emissive: 0.5 },
  ],
];
const PIT: readonly PropPart[] = [
  ['cyl', [0.8, 0.8, 0.16], '#e0233d', [0, 0, 0], { ...LACK, rot: [UP], emissive: 0.2 }],
  ['cyl', [0.56, 0.56, 0.06], '#1d1410', [0, 0, -0.09], { ...MATT, rot: [UP] }],
];
const GLASS: readonly PropPart[] = [
  ['cyl', [1.1, 0.85, 1.05], '#dff4ff', [0, 0, 0], { alpha: 0.35, finish: 'glanz' }],
  ['cyl', [0.86, 0.86, 0.1], '#7fb7d6', [0, -0.5, 0], LACK],
];
const MARBLE: readonly PropPart[] = [
  ['ball', [0.78], SLOT_COLOR, [0, 0, 0], { finish: 'glanz', detail: 16, emissive: 0.2 }],
];
const ARROW: readonly PropPart[] = [
  ['cyl', [0, 0.42, 0.4], SLOT_COLOR, [0, 0, 0], { detail: 3, rot: [0, 0, -UP], emissive: 0.6 }],
];

const spotOf = (row: number, x: number) => ({ x: x * COL, y: TOP - row * ROW });

interface Seat {
  readonly node: TransformNode;
  readonly arrow: TransformNode;
  readonly sign: TransformNode;
}

class MurmelbahnMerken extends KitMinigame<MurmelLogic, MurmelEvent> {
  private readonly seats = new Map<Slot, Seat>();
  private readonly lids = new Map<number, TransformNode>();
  private readonly pools = new Map<Fixture, NodePool<TransformNode>>();

  constructor() {
    super(INFO, 'murmel', MurmelLogic, MurmelBot);
  }

  protected async build(stage: MinigameStage, _logic: MurmelLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'seite', ROOM, { zoom: 0.95, targetY: 5.3 });
    await buildArena(stage, ROOM, { ort: 'spielzimmer', kulisse: true });
    buildProp(stage, 'murmelbahn', BOARD, 0);
    for (let row = 1; row < R.rows; row++) {
      await stage.pace();
      for (const x of columns(row)) {
        const key = cell(row, x);
        this.lids.set(key, buildProp(stage, 'deckel', LID, key, { ...spotOf(row, x), z: 0.5 }));
      }
    }
    for (const x of columns(R.rows)) {
      buildProp(stage, 'glas', GLASS, x + R.edge, { x: x * COL, y: GLASS_Y, z: FACE });
    }
    this.pools.set('stern', await propPool(stage, 'stern', STAR, R.stars));
    this.pools.set('loch', await propPool(stage, 'loch', PIT, R.holes));
    for (const player of ctx.players) {
      const { slot, color: slotColor } = player;
      await stage.pace();
      const node = buildProp(stage, 'murmel', MARBLE, slot, { slotColor });
      buildSlotPlate(
        stage,
        player,
        { parent: node, z: -0.42, radius: 0.26, rim: false },
        `m${slot}`,
      );
      this.seats.set(slot, {
        node,
        arrow: buildProp(stage, 'weichenpfeil', ARROW, slot, { slotColor, hidden: true }),
        sign: buildSlotPlate(stage, player, { y: GLASS_Y - 0.05, z: FACE - 0.62, radius: 0.36 }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: MurmelLogic): MurmelEvent | null {
    return input.type === 'press' ? logic.steer(slot, input.button === 'a' ? -1 : 1) : null;
  }

  protected override status(slot: Slot, logic: MurmelLogic) {
    const gain = logic.marble(slot)?.gain ?? 0;
    if (logic.rounds.phase !== 'loesen') return undefined;
    return gain === 0 ? 'nichts' : gain < 0 ? `${gain}` : `+${gain}`;
  }

  protected override banner({ rounds }: MurmelLogic) {
    if (rounds.phase === 'zeigen') return 'Gut merken!';
    return rounds.phase === 'fragen' ? 'A links, B rechts' : undefined;
  }

  protected onEvent(event: MurmelEvent, fx: Sdk.MinigameFx, logic: MurmelLogic): void {
    if (event.type === 'phase') {
      if (event.phase === 'zeigen') fx.sound('pop');
      else if (event.phase === 'fragen') fx.sound('go');
      return;
    }
    if (event.type === 'switch') {
      fx.sound('tick', { volume: 0.25 });
      return;
    }
    const { marble } = event;
    const at = { ...spotOf(logic.row, marble.x), z: 0 };
    const color = this.figures.get(marble.slot)?.player.color;
    if (event.type === 'bump') {
      fx.sound('hit', { volume: 0.35, pitch: 1.6 });
      fx.burst('impact', at, color);
    } else if (event.type === 'touch') {
      const good = event.fixture === 'stern';
      fx.sound(good ? 'coin' : 'fall', { volume: 0.5 });
      fx.burst(good ? 'sparkle' : 'smoke', at);
    } else {
      const own = event.owner === marble.slot;
      fx.sound(own ? 'score' : 'bump', { volume: 0.5 });
      if (own) fx.burst('confetti', { ...at, y: GLASS_Y + 0.6 }, color);
    }
  }

  protected sync(dt: number, logic: MurmelLogic): void {
    const { open } = logic;
    for (const pool of this.pools.values()) pool.releaseAll();
    for (const [key, lid] of this.lids) {
      const fixture = open || logic.found.has(key) ? logic.fixtures.get(key) : undefined;
      lid.setEnabled(!fixture);
      // Zugedeckt steht nichts in der Szene, was das Geheimnis verraten könnte.
      if (fixture) this.pools.get(fixture)?.acquire(key).position.copyFrom(lid.position);
    }
    for (const [x, slot] of logic.glasses) {
      const sign = this.seats.get(slot)?.sign;
      sign?.setEnabled(open);
      if (sign) sign.position.x = x * COL;
    }
    for (const marble of logic.marbles) this.syncMarble(marble, logic, dt);
  }

  private syncMarble(marble: Marble, logic: MurmelLogic, dt: number): void {
    const { slot } = marble;
    const seat = this.seats.get(slot);
    if (!seat) return;
    const { phase } = logic.rounds;
    const here = spotOf(logic.row, marble.x);
    // Im Glas liegt sie, sobald aufgelöst ist.
    const fallen = phase === 'loesen' || phase === 'ende';
    const sink = fallen ? here.y - GLASS_Y + 0.1 : logic.rolled ** 2 * 0.62;
    const rim = logic.row === 0 ? 0.35 : 0.42;
    const jump = marble.bumped && phase === 'fragen' ? Math.sin(logic.rolled * Math.PI) * 0.25 : 0;
    const { position } = seat.node;
    const ease = dt === 0 || logic.row === 0 ? 1 : Math.min(1, dt * 16);
    // Nach einem Abpraller können zwei in derselben Rinne liegen, dann rücken sie auseinander.
    const pair = logic.marbles.filter(({ x }) => x === marble.x);
    const apart = (pair.indexOf(marble) - (pair.length - 1) / 2) * 0.55;
    position.x += (here.x + apart - position.x) * ease;
    const y = here.y + rim - sink + jump;
    position.y += (y - position.y) * ease;
    position.z = FACE - 0.25;
    const { choice } = marble;
    seat.arrow.setEnabled(choice !== null && phase === 'fragen' && !this.over);
    seat.arrow.position.set(position.x + (choice ?? 0) * 0.68, position.y, position.z);
    seat.arrow.rotation.y = choice === -1 ? Math.PI : 0;
    const figure = this.figures.get(slot);
    const x = (this.ctx?.players.findIndex((player) => player.slot === slot) ?? 0) * 2.4 - 3.6;
    figure?.place(x, -2.1, Math.PI);
    const sad = phase === 'loesen' && marble.gain < 0;
    figure?.show({ stunned: sad, moving: false }, dt, this.over);
  }
}

export const murmelbahnMerken: Sdk.MinigameModule = {
  info: INFO,
  create: () => new MurmelbahnMerken(),
};
