/**
 * Logik von Dosen-Roboter (rein, MG-061): Auf drei Regalbrettern laufen Roboter in Dosenform. Wer
 * sein Zielkreuz auf einem ruhen lässt, wird bemerkt: Der Roboter erschrickt und huscht vom Kreuz
 * weg. Geworfen wird auf eine Stelle, der Ball braucht einen Moment dorthin.
 */
import {
  createAim,
  Flights,
  MatchRules,
  setAimStick,
  stepAim,
  type AimState,
  type Flight,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const DOSEN_RULES = {
  box: { minX: -6.2, maxX: 6.2, minY: 0.6, maxY: 6.2 },
  /** Mitte der Roboter je Brett und ihre Punkte (unten nach oben). */
  shelves: [1.1, 3.2, 5.3],
  points: [1, 2, 3],
  /** Laufwege links und rechts bis hier, Tempo je Brett. */
  edge: 5.6,
  walk: [0.8, 1.1, 1.5],
  perShelf: 3,
  aimSpeed: 7.5,
  flightS: 0.42,
  /** Zwei Bälle in der Hand, dann kommt alle `ballS` einer nach. */
  balls: 2,
  ballS: 1.15,
  hitX: 0.7,
  hitY: 0.8,
  /** So nah am Zielkreuz fühlt sich ein Roboter beobachtet, so lange hält er es aus. */
  gaze: 0.85,
  nerveS: [0.5, 0.95],
  dashS: 0.42,
  dashSpeed: 5.2,
  calmS: 1.1,
  fallS: 1.3,
  goal: 25,
} as const;

export interface Robot {
  readonly id: number;
  readonly shelf: number;
  x: number;
  way: number;
  /** Wie lange schon ein Zielkreuz auf ihm ruht (s) und wie viel er aushält. */
  fear: number;
  nerve: number;
  dashUntil: number;
  calmUntil: number;
  /** Abgeschossen bis; danach kommt ein neuer. */
  downUntil: number;
}

export interface Thrower extends AimState {
  balls: number;
  nextBallAt: number;
}

export interface Ball {
  readonly x: number;
  readonly y: number;
}

export type DosenEvent =
  | { readonly type: 'throw' | 'empty'; readonly who: Thrower }
  | { readonly type: 'dash' | 'back'; readonly robot: Robot }
  | { readonly type: 'hit'; readonly robot: Robot; readonly slot: Slot; readonly points: number }
  | { readonly type: 'miss'; readonly ball: Ball };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'oben', min: 3, text: (name, n) => `${name} räumt ${n}× ganz oben ab.` },
  { kind: 'top', stat: 'flucht', min: 2, text: (name, n) => `${name} trifft ${n} Flüchtende.` },
  { kind: 'top', stat: 'daneben', min: 6, text: (name, n) => `${name} trifft ${n}× die Wand.` },
];

export class DosenLogic extends MatchRules<'oben' | 'flucht' | 'daneben'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly throwers: Thrower[];
  readonly robots: Robot[];
  readonly flights = new Flights<Ball>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const { balls, edge, perShelf, shelves } = DOSEN_RULES;
    this.throwers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 10;
      return { ...createAim(slot, x, 2), balls, nextBallAt: 0 };
    });
    this.robots = shelves.flatMap((_, shelf) =>
      Array.from({ length: perShelf }, (_, n) => {
        const x = ((n + 0.3 + rng.next() * 0.4) / perShelf - 0.5) * 2 * edge;
        const way = rng.next() < 0.5 ? -1 : 1;
        const calm = { fear: 0, dashUntil: 0, calmUntil: 0, downUntil: 0 };
        return { id: shelf * perShelf + n, shelf, x, way, nerve: this.nerve(), ...calm };
      }),
    );
  }

  override get finished(): boolean {
    return super.finished || this.board.entries().some(({ score }) => score >= DOSEN_RULES.goal);
  }

  thrower(slot: Slot): Thrower | undefined {
    return this.throwers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.thrower(slot);
    if (who) setAimStick(who, x, y);
    return null;
  }

  isUp(robot: Robot): boolean {
    return this.clock.time >= robot.downUntil;
  }

  isDashing(robot: Robot): boolean {
    return this.clock.time < robot.dashUntil;
  }

  /** Geschwindigkeit entlang des Bretts. */
  speedOf(robot: Robot): number {
    return robot.way * (this.isDashing(robot) ? DOSEN_RULES.dashSpeed : this.walkSpeed(robot));
  }

  /** Der Roboter unter einem Punkt der Wand (der nächste, falls mehrere). */
  robotAt(x: number, y: number): Robot | null {
    const { hitX, hitY, shelves } = DOSEN_RULES;
    const near = this.robots.filter((robot) => {
      const level = shelves[robot.shelf] ?? 0;
      return this.isUp(robot) && Math.abs(robot.x - x) <= hitX && Math.abs(level - y) <= hitY;
    });
    return near.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] ?? null;
  }

  throwBall(slot: Slot): DosenEvent | null {
    const who = this.thrower(slot);
    if (!who || this.finished) return null;
    if (who.balls === 0) return { type: 'empty', who };
    const now = this.clock.time;
    if (who.balls === DOSEN_RULES.balls) who.nextBallAt = now + DOSEN_RULES.ballS;
    who.balls--;
    this.flights.launch(slot, now, DOSEN_RULES.flightS, { x: who.x, y: who.y });
    return { type: 'throw', who };
  }

  step(dt: number): DosenEvent[] {
    if (this.finished) return [];
    const R = DOSEN_RULES;
    const events: DosenEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const who of this.throwers) {
      stepAim(who, dt, R.aimSpeed, R.box);
      if (who.balls >= R.balls || now < who.nextBallAt) continue;
      who.balls++;
      who.nextBallAt = now + R.ballS;
    }
    for (const robot of this.robots) this.walk(robot, dt, now, events);
    for (const ball of this.flights.land(now)) events.push(this.strike(ball, now));
    return events;
  }

  private walk(robot: Robot, dt: number, now: number, events: DosenEvent[]): void {
    const R = DOSEN_RULES;
    if (robot.downUntil > 0 && now >= robot.downUntil) {
      // Ein neuer Roboter rollt am Rand auf das Brett.
      robot.downUntil = 0;
      robot.way = this.rng.next() < 0.5 ? -1 : 1;
      robot.x = -robot.way * R.edge;
      robot.calmUntil = now + R.calmS;
      events.push({ type: 'back', robot });
    }
    if (!this.isUp(robot)) return;
    robot.x += this.speedOf(robot) * dt;
    if (Math.abs(robot.x) > R.edge) {
      robot.x = Math.sign(robot.x) * R.edge;
      robot.way = -Math.sign(robot.x);
    }
    if (now < robot.calmUntil || this.isDashing(robot)) return;
    const level = R.shelves[robot.shelf] ?? 0;
    const eye = this.throwers.find(({ x, y }) => Math.hypot(x - robot.x, y - level) < R.gaze);
    robot.fear = eye ? robot.fear + dt : Math.max(0, robot.fear - dt * 0.7);
    if (!eye || robot.fear < robot.nerve) return;
    // Weg vom Kreuz, am Rand notgedrungen darunter durch.
    const away = robot.x >= eye.x ? 1 : -1;
    robot.way = Math.abs(robot.x + away * 2) > R.edge ? -away : away;
    robot.fear = 0;
    robot.nerve = this.nerve();
    robot.dashUntil = now + R.dashS;
    robot.calmUntil = robot.dashUntil + R.calmS;
    events.push({ type: 'dash', robot });
  }

  private strike({ slot, x, y }: Ball & Flight, now: number): DosenEvent {
    const robot = this.robotAt(x, y);
    if (!robot) {
      this.tally.count(slot, 'daneben');
      return { type: 'miss', ball: { x, y } };
    }
    if (robot.shelf === 2) this.tally.count(slot, 'oben');
    if (this.isDashing(robot)) this.tally.count(slot, 'flucht');
    robot.downUntil = now + DOSEN_RULES.fallS;
    robot.fear = 0;
    const points = DOSEN_RULES.points[robot.shelf] ?? 1;
    this.board.add(slot, points);
    return { type: 'hit', robot, slot, points };
  }

  private walkSpeed(robot: Robot): number {
    return DOSEN_RULES.walk[robot.shelf] ?? 1;
  }

  private nerve(): number {
    const [low, high] = DOSEN_RULES.nerveS;
    return low + this.rng.next() * (high - low);
  }
}
