/**
 * Neige-Labyrinth (MG-077) – Ansicht: vier Holzbretter von oben, jedes neigt sich sichtbar mit dem
 * Stick. Rot blinkende Ringe kündigen Löcher an, die Flagge steckt im aktuellen Ziel.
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
import { NeigeBot } from './bot.ts';
import { NEIGE_LABYRINTH_INFO as INFO } from './info.ts';
import {
  cellAt,
  NEIGE_RULES as R,
  NeigeLogic,
  type NeigeEvent,
  type TiltBoard,
  type Wall,
} from './logic.ts';

const ROOM = arenaLayout({ form: 'eckig', halfX: 5.8, halfZ: 5.8 });
/** Mitten der vier Bretter und Höhe der Oberfläche. */
const SEATS = [
  [-3.15, 2.9],
  [3.15, 2.9],
  [-3.15, -2.9],
  [3.15, -2.9],
] as const;
const HIGH = 0.9;
const HALF = R.cells / 2;
const TILT = 0.2;
const WOOD = '#e2b47c';
const MATT = { finish: 'matt', detail: 24 } as const;
const LACK = { finish: 'lack', detail: 18 } as const;

const BOARD: readonly PropPart[] = [
  ['box', [R.cells + 0.5, 0.16, R.cells + 0.5], SLOT_COLOR, [0, -0.13, 0], LACK],
  ['box', [R.cells, 0.1, R.cells], WOOD, [0, -0.05, 0], MATT],
];
const FOOT: readonly PropPart[] = [['ball', [1.3], '#6b4428', [0, 0.1, 0], MATT]];
const wallPart = ({ from, to }: Wall): PropPart => [
  'box',
  [Math.abs(to.x - from.x) + 0.12, 0.34, Math.abs(to.z - from.z) + 0.12],
  '#8a5a3c',
  [(from.x + to.x) / 2, 0.15, (from.z + to.z) / 2],
  MATT,
];
const HOLE: readonly PropPart[] = [
  ['disc', [R.holeR * 2.5], '#1d1410', [0, 0.012, 0], { detail: 22 }],
];
const WARN: readonly PropPart[] = [
  ['ring', [R.holeR * 2.5, 0.08], '#ff3b30', [0, 0.04, 0], { emissive: 0.8, detail: 22 }],
];
const GOAL: readonly PropPart[] = [
  ['disc', [R.goalR * 2.2], '#4fd66a', [0, 0.015, 0], { emissive: 0.15, detail: 24 }],
  ['cyl', [0.06, 0.06, 0.8], '#ffffff', [0.38, 0.4, 0.34], { ...MATT, detail: 8 }],
  ['box', [0.36, 0.05, 0.26], '#1f9e4b', [0.56, 0.78, 0.34], { emissive: 0.15 }],
];
const MARBLE: readonly PropPart[] = [
  ['ball', [R.ball * 2.2], SLOT_COLOR, [0, R.ball, 0], LACK],
  ['ball', [R.ball * 0.8], '#ffffff', [0, R.ball * 1.85, 0], { ...LACK, emissive: 0.3 }],
];

interface Desk extends Record<'board' | 'goal', TransformNode> {
  readonly x: number;
  readonly z: number;
  readonly holes: readonly { readonly hole: TransformNode; readonly warn: TransformNode }[];
  readonly marbles: readonly TransformNode[];
}

class NeigeLabyrinth extends KitMinigame<NeigeLogic, NeigeEvent> {
  private readonly desks = new Map<Slot, Desk>();

  constructor() {
    super(INFO, 'neige', NeigeLogic, NeigeBot);
  }

  protected async build(stage: MinigameStage, logic: NeigeLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'draufsicht', ROOM, { zoom: 0.86 });
    await buildArena(stage, ROOM, { ort: 'spielzimmer', kulisse: true });
    const plan = [...BOARD, ...logic.walls.map(wallPart)];
    for (const [index, player] of ctx.players.entries()) {
      const { slot, color: slotColor } = player;
      const [x, z] = SEATS[index] ?? SEATS[0];
      await stage.pace();
      buildProp(stage, 'brettfuss', FOOT, slot, { x, z });
      const parent = buildProp(stage, 'neigebrett', plan, slot, { x, y: HIGH, z, slotColor });
      const key = (n: number) => `${String(slot)}-${String(n)}`;
      this.desks.set(slot, {
        ...{ x, z, board: parent },
        goal: buildProp(stage, 'zielfahne', GOAL, slot, { parent }),
        holes: logic.holes.map((hole) => {
          const at = { parent, x: hole.x, z: hole.z, hidden: true };
          return {
            hole: buildProp(stage, 'kugelloch', HOLE, key(hole.id), at),
            warn: buildProp(stage, 'lochwarnung', WARN, key(hole.id), at),
          };
        }),
        marbles: [0, 1].map((n) => {
          return buildProp(stage, 'murmel', MARBLE, key(n), { parent, slotColor, hidden: true });
        }),
      });
      this.figures.set(slot, await SlotFigure.create(stage, player));
    }
  }

  protected input(slot: Slot, input: MinigameInput, logic: NeigeLogic): null {
    return input.type === 'move' ? logic.setStick(slot, input.x, input.y) : null;
  }

  protected override status(slot: Slot, logic: NeigeLogic) {
    const board = logic.tiltBoard(slot);
    return board && `Ziel: ${String(logic.goalValue(board))} Punkte`;
  }

  protected override banner({ clock }: NeigeLogic) {
    const since = clock.time - R.secondS;
    return since >= 0 && since < 2.5 ? 'Jetzt rollen zwei Kugeln!' : undefined;
  }

  protected onEvent(event: NeigeEvent, fx: Sdk.MinigameFx): void {
    switch (event.type) {
      case 'hole': {
        fx.sound('tick', { pitch: 0.6 });
        return;
      }
      case 'open': {
        fx.sound('pop', { pitch: 0.6 });
        return;
      }
      case 'second': {
        fx.sound('go');
        return;
      }
      case 'goal': {
        fx.sound(event.value === R.goalMax ? 'score' : 'coin', { volume: 0.7 });
        fx.burst('sparkle', this.at(event.slot, event.at), '#4fd66a');
        return;
      }
      case 'fall': {
        fx.sound('fall', { volume: 0.6 });
        fx.burst('smoke', this.at(event.slot, event.at));
      }
    }
  }

  private at(slot: Slot, { x, z }: { x: number; z: number }) {
    const desk = this.desks.get(slot);
    return { x: (desk?.x ?? 0) + x, y: HIGH + 0.4, z: (desk?.z ?? 0) + z };
  }

  protected sync(dt: number, logic: NeigeLogic): void {
    for (const board of logic.boards) this.syncOne(board, logic, dt);
  }

  private syncOne(me: TiltBoard, logic: NeigeLogic, dt: number): void {
    const desk = this.desks.get(me.slot);
    if (!desk) return;
    const now = logic.clock.time;
    desk.board.rotation.set(me.tiltZ * TILT, 0, -me.tiltX * TILT);
    const goal = cellAt(logic.goalCell(me));
    desk.goal.position.set(goal.x, 0, goal.z);
    desk.goal.setEnabled(!this.over);
    for (const [n, { opensAt }] of logic.holes.entries()) {
      const view = desk.holes[n];
      view?.hole.setEnabled(now >= opensAt);
      const soon = now >= opensAt - R.holeWarnS && now < opensAt;
      view?.warn.setEnabled(now >= opensAt || (soon && Math.sin(now * 16) > -0.2));
    }
    for (const [n, node] of desk.marbles.entries()) {
      const ball = me.marbles[n];
      node.setEnabled(ball?.backAt === 0);
      if (ball) node.position.set(ball.x, 0, ball.z);
    }
    const side = Math.sign(desk.x);
    const figure = this.figures.get(me.slot);
    figure?.place(desk.x + side * (HALF + 1.15), desk.z, (-side * Math.PI) / 2);
    figure?.show({ stunned: false, moving: false }, dt, this.over);
  }
}

export const neigeLabyrinth: Sdk.MinigameModule = {
  info: INFO,
  create: () => new NeigeLabyrinth(),
};
