/**
 * Logik des Neige-Labyrinths (rein, MG-077): vier gleiche Holzbretter, auf jedem dieselben Wände,
 * Ziele und Löcher. Der Stick neigt das Brett, die Kugel rollt träge hinterher. Ziele verlieren an
 * Wert, Löcher gehen mit Vorwarnung auf, später rollt eine zweite Kugel mit.
 */
import { clampStick, MatchRules, type HighlightRule, type Point } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const NEIGE_RULES = {
  /** Kacheln je Seite, Kantenlänge 1. */
  cells: 5,
  ball: 0.19,
  accel: 4.6,
  rolling: 1.25,
  bounce: 0.25,
  /** So schnell folgt das Brett dem Stick (1/s). */
  tilting: 7,
  /** Wand-Durchgänge, die über das reine Labyrinth hinaus offen sind. */
  loops: 6,
  goalR: 0.34,
  goalMax: 8,
  goalMin: 2,
  goalDropS: 1.2,
  holeR: 0.19,
  holeOff: 0.27,
  holeWarnS: 2,
  holeFromS: 7,
  holeEveryS: 6,
  holes: 5,
  backS: 1.3,
  secondS: 27,
} as const;

export interface Wall {
  readonly from: Point;
  readonly to: Point;
}

export interface Hole extends Point {
  readonly id: number;
  readonly opensAt: number;
}

export interface Marble extends Point {
  readonly id: number;
  vx: number;
  vz: number;
  /** Gefallen: kommt dann wieder. 0 = rollt. */
  backAt: number;
}

export interface TiltBoard {
  readonly slot: Slot;
  stickX: number;
  stickY: number;
  tiltX: number;
  tiltZ: number;
  marbles: Marble[];
  /** Wie viele Ziele schon erreicht sind (Nummer des aktuellen). */
  goal: number;
  goalAt: number;
}

export type NeigeEvent =
  | { readonly type: 'goal'; readonly slot: Slot; readonly at: Point; readonly value: number }
  | { readonly type: 'fall'; readonly slot: Slot; readonly at: Point }
  | { readonly type: 'hole' | 'open' | 'second' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'flott', min: 2, text: (n, c) => `${n} ist ${c}× blitzschnell im Ziel.` },
  { kind: 'top', stat: 'loch', min: 3, text: (n, c) => `${n} versenkt ${c} Kugeln im Loch.` },
];

const N = NEIGE_RULES.cells;
/** Mitte einer Kachel; das Brett liegt um den Ursprung. */
export const cellAt = (cell: number): Point => ({
  x: (cell % N) - (N - 1) / 2,
  z: Math.floor(cell / N) - (N - 1) / 2,
});
export const cellOf = ({ x, z }: Point): number => {
  const at = (v: number) => Math.max(0, Math.min(N - 1, Math.round(v + (N - 1) / 2)));
  return at(z) * N + at(x);
};

/** Labyrinth: offene Durchgänge je Kachel (Tiefensuche plus ein paar Schleifen). */
export function carveMaze(rng: MinigameRng): ReadonlySet<number>[] {
  const open = Array.from({ length: N * N }, () => new Set<number>());
  const beside = (cell: number) =>
    [
      cell % N > 0 ? cell - 1 : -1,
      cell % N < N - 1 ? cell + 1 : -1,
      cell - N,
      cell + N < N * N ? cell + N : -1,
    ].filter((next) => next >= 0);
  const link = (a: number, b: number) => {
    open[a]?.add(b);
    open[b]?.add(a);
  };
  const seen = new Set([0]);
  const path = [0];
  while (path.length > 0) {
    const cell = path.at(-1) ?? 0;
    const fresh = beside(cell).filter((next) => !seen.has(next));
    if (fresh.length === 0) {
      path.pop();
      continue;
    }
    const next = rng.pick(fresh);
    link(cell, next);
    seen.add(next);
    path.push(next);
  }
  for (let n = 0; n < NEIGE_RULES.loops; n++) {
    const cell = rng.int(0, N * N - 1);
    link(cell, rng.pick(beside(cell)));
  }
  return open;
}

/** Wandstücke zwischen Kacheln ohne Durchgang und der Rand. */
export function mazeWalls(open: readonly ReadonlySet<number>[]): Wall[] {
  const walls: Wall[] = [];
  const half = N / 2;
  for (let line = 0; line < N; line++) {
    for (let step = 1; step < N; step++) {
      const [a, b] = [line * N + step - 1, line * N + step];
      const [c, d] = [(step - 1) * N + line, step * N + line];
      const [at, side] = [step - half, line - half];
      if (!open[a]?.has(b)) walls.push({ from: { x: at, z: side }, to: { x: at, z: side + 1 } });
      if (!open[c]?.has(d)) walls.push({ from: { x: side, z: at }, to: { x: side + 1, z: at } });
    }
  }
  for (const s of [-half, half]) {
    walls.push({ from: { x: s, z: -half }, to: { x: s, z: half } });
    walls.push({ from: { x: -half, z: s }, to: { x: half, z: s } });
  }
  return walls;
}

export class NeigeLogic extends MatchRules<'flott' | 'loch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly open: readonly ReadonlySet<number>[];
  readonly walls: readonly Wall[];
  readonly goals: readonly number[];
  readonly holes: readonly Hole[];
  readonly boards: TiltBoard[];
  private second = false;
  private told = new Set<string>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.open = carveMaze(rng);
    this.walls = mazeWalls(this.open);
    const middle = (N * N - 1) / 2;
    this.goals = Array.from({ length: 40 }).reduce<number[]>((list) => {
      const last = cellAt(list.at(-1) ?? middle);
      let next: number;
      do next = rng.int(0, N * N - 1);
      while (Math.abs(cellAt(next).x - last.x) + Math.abs(cellAt(next).z - last.z) < 3);
      return [...list, next];
    }, []);
    this.holes = this.dig(middle);
    this.boards = slots.map((slot) => ({
      slot,
      ...{ stickX: 0, stickY: 0, tiltX: 0, tiltZ: 0, goal: 0, goalAt: 0 },
      marbles: [{ id: 0, ...cellAt(middle), vx: 0, vz: 0, backAt: 0 }],
    }));
  }

  /** Löcher sitzen in einer Ecke der Kachel, daneben kommt man vorbei. */
  private dig(middle: number): Hole[] {
    const R = NEIGE_RULES;
    const used = new Set([middle]);
    return Array.from({ length: R.holes }, (_, id) => {
      let cell: number;
      do cell = this.rng.int(0, N * N - 1);
      while (used.has(cell));
      used.add(cell);
      const { x, z } = cellAt(cell);
      const [sx, sz] = [this.rng.pick([-1, 1]), this.rng.pick([-1, 1])];
      const opensAt = R.holeFromS + id * R.holeEveryS;
      return { id, x: x + sx * R.holeOff, z: z + sz * R.holeOff, opensAt };
    });
  }

  tiltBoard(slot: Slot): TiltBoard | undefined {
    return this.boards.find((board) => board.slot === slot);
  }

  goalCell(board: TiltBoard): number {
    return this.goals[board.goal % this.goals.length] ?? 0;
  }

  /** Was das aktuelle Ziel gerade wert ist. */
  goalValue(board: TiltBoard): number {
    const { goalDropS, goalMax, goalMin } = NEIGE_RULES;
    return Math.max(goalMin, goalMax - Math.floor((this.clock.time - board.goalAt) / goalDropS));
  }

  setStick(slot: Slot, x: number, y: number): null {
    const board = this.tiltBoard(slot);
    if (board) ({ x: board.stickX, y: board.stickY } = clampStick(x, y));
    return null;
  }

  step(dt: number): NeigeEvent[] {
    if (this.finished) return [];
    const events: NeigeEvent[] = [];
    this.clock.tick(dt);
    this.announce(events);
    const follow = Math.min(1, NEIGE_RULES.tilting * dt);
    for (const board of this.boards) {
      board.tiltX += (board.stickX - board.tiltX) * follow;
      board.tiltZ += (board.stickY - board.tiltZ) * follow;
      for (const marble of board.marbles) this.roll(board, marble, dt, events);
    }
    return events;
  }

  private announce(events: NeigeEvent[]): void {
    const now = this.clock.time;
    const once = (key: string, type: 'hole' | 'open') => {
      if (this.told.has(key)) return;
      this.told.add(key);
      events.push({ type });
    };
    for (const { id, opensAt } of this.holes) {
      if (now >= opensAt - NEIGE_RULES.holeWarnS) once(`w${id}`, 'hole');
      if (now >= opensAt) once(`o${id}`, 'open');
    }
    if (this.second || now < NEIGE_RULES.secondS) return;
    this.second = true;
    const start = cellAt((N * N - 1) / 2);
    for (const { marbles } of this.boards) {
      marbles.push({ id: 1, ...start, vx: 0, vz: 0, backAt: 0 });
    }
    events.push({ type: 'second' });
  }

  private roll(board: TiltBoard, ball: Marble, dt: number, events: NeigeEvent[]): void {
    const R = NEIGE_RULES;
    const now = this.clock.time;
    if (ball.backAt > 0) {
      if (now < ball.backAt) return;
      Object.assign(ball, cellAt((N * N - 1) / 2), { vx: 0, vz: 0, backAt: 0 });
    }
    const drag = Math.max(0, 1 - R.rolling * dt);
    ball.vx = (ball.vx + board.tiltX * R.accel * dt) * drag;
    ball.vz = (ball.vz + board.tiltZ * R.accel * dt) * drag;
    const at = ball as { x: number; z: number };
    at.x += ball.vx * dt;
    at.z += ball.vz * dt;
    for (const wall of this.walls) bounceOff(ball, wall);
    const hole = this.holes.find(
      ({ opensAt, x, z }) => now >= opensAt && Math.hypot(ball.x - x, ball.z - z) < R.holeR,
    );
    if (hole) {
      ball.backAt = now + R.backS;
      this.tally.count(board.slot, 'loch');
      events.push({ type: 'fall', slot: board.slot, at: { x: hole.x, z: hole.z } });
      return;
    }
    const goal = cellAt(this.goalCell(board));
    if (Math.hypot(ball.x - goal.x, ball.z - goal.z) > R.goalR) return;
    const value = this.goalValue(board);
    this.board.add(board.slot, value);
    if (value === R.goalMax) this.tally.count(board.slot, 'flott');
    board.goal++;
    board.goalAt = now;
    events.push({ type: 'goal', slot: board.slot, at: goal, value });
  }
}

/** Kugel gegen Wandstück: herausschieben und zurückprallen. */
function bounceOff(ball: Marble, { from, to }: Wall): void {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const t = ((ball.x - from.x) * dx + (ball.z - from.z) * dz) / (dx * dx + dz * dz);
  const near = Math.max(0, Math.min(1, t));
  const [nx, nz] = [ball.x - from.x - dx * near, ball.z - from.z - dz * near];
  const gap = Math.hypot(nx, nz);
  const reach = NEIGE_RULES.ball + 0.06;
  if (gap >= reach || gap < 1e-6) return;
  const at = ball as { x: number; z: number };
  at.x += (nx / gap) * (reach - gap);
  at.z += (nz / gap) * (reach - gap);
  const into = (ball.vx * nx + ball.vz * nz) / gap;
  if (into >= 0) return;
  ball.vx -= ((1 + NEIGE_RULES.bounce) * into * nx) / gap;
  ball.vz -= ((1 + NEIGE_RULES.bounce) * into * nz) / gap;
}
