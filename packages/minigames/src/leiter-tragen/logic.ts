/**
 * Logik von „Leiter tragen“ (rein, MG-179): Zwei Leute halten je ein Ende einer starren Leiter und
 * tragen sie durch enge Gassen unter kaputte Lampen. Steht die Mitte lange genug darunter, leuchtet
 * die Lampe. Kisten und die Leiter der anderen versperren den Weg. Allein rollt das Ende hinterher.
 */
import {
  blockRod,
  createRod,
  distance,
  fixLength,
  moveEnd,
  PairRules,
  partRods,
  rodPoint,
  type Block,
  type Crews,
  type HighlightRule,
  type Point,
  type Rod,
  type Side,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

const crate = (x: number, z: number): Block => ({ x, z, halfX: 1, halfZ: 0.75 });

export const LADDER_RULES = {
  halfX: 7.2,
  halfZ: 4.1,
  length: 2.5,
  radius: 0.36,
  speed: [4.1, 5.2, 4.1],
  crates: [
    crate(-3.7, 1.7),
    crate(0, 1.7),
    crate(3.7, 1.7),
    crate(-3.7, -1.7),
    crate(0, -1.7),
    crate(3.7, -1.7),
  ],
  /** Lampen in den Gassen (Kreuzungen und Enden). */
  spots: [
    ...[-5.9, -1.85, 1.85, 5.9].flatMap((x) => [
      { x, z: 1.7 },
      { x, z: -1.7 },
    ]),
    { x: -3.7, z: 0 },
    { x: 3.7, z: 0 },
    { x: 0, z: 0 },
    { x: 0, z: 3.3 },
    { x: 0, z: -3.3 },
  ],
  lamps: 2,
  reach: 0.75,
  fixS: 0.9,
  /** Punkte einer Lampe am Anfang und gegen Ende. */
  worth: [2, 3],
  lateAt: 0.6,
  growS: 0.7,
} as const;

export interface Ladder {
  readonly side: Side;
  readonly rod: Rod;
  /** Stößt gerade irgendwo an (für Ton und Zeichen). */
  stuck: boolean;
}

export interface Lamp extends Point {
  readonly id: number;
  /** Wie weit jede Seite mit dem Reparieren ist (s). */
  readonly work: [number, number];
}

export type LadderEvent =
  | { readonly type: 'fixed'; readonly lamp: Lamp; readonly side: Side; readonly points: number }
  | { readonly type: 'lamp'; readonly lamp: Lamp }
  | { readonly type: 'work'; readonly lamp: Lamp }
  | { readonly type: 'clash' | 'knock'; readonly at: Point };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'lampe',
    min: 3,
    text: (name, n) => `${name} macht ${n} Lampen wieder hell.`,
  },
  {
    kind: 'top',
    stat: 'eckig',
    min: 6,
    text: (name, n) => `${name} eckt ${n}× mit der Leiter an.`,
  },
];

export class LadderLogic extends PairRules<'lampe' | 'eckig'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly ladders: readonly [Ladder, Ladder];
  readonly lamps: Lamp[] = [];
  private readonly sticks = new Map<Slot, { x: number; y: number }>();
  private nextId = 0;
  private growAt = 0;
  private clashAt = -9;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    const { length } = LADDER_RULES;
    this.ladders = [
      { side: 0, rod: createRod({ x: -5.9, z: 0 }, 0, length), stuck: false },
      { side: 1, rod: createRod({ x: 5.9, z: 0 }, 0, length), stuck: false },
    ];
    this.light();
    this.light();
  }

  /** Ende der Leiter, das jemand hält. */
  endOf(slot: Slot): 'a' | 'b' {
    return this.crews[this.sideOf(slot)][0] === slot ? 'a' : 'b';
  }

  stickOf(slot: Slot): { readonly x: number; readonly y: number } {
    return this.sticks.get(slot) ?? { x: 0, y: 0 };
  }

  setStick(slot: Slot, x: number, y: number): null {
    this.stir(slot, Math.hypot(x, y) > 0.1);
    const scale = 1 / Math.max(1, Math.hypot(x, y));
    this.sticks.set(slot, { x: x * scale, y: y * scale });
    return null;
  }

  /** Neue kaputte Lampe, für beide Seiten möglichst gleich weit weg. */
  private light(): Lamp {
    const R = LADDER_RULES;
    const middles = this.ladders.map(({ rod }) => rodPoint(rod, 0.5));
    const open = R.spots.filter(
      (spot) =>
        this.lamps.every((lamp) => distance(lamp, spot) > 2.5) &&
        middles.every((middle) => distance(middle, spot) > 2),
    );
    const uneven = (spot: Point) => {
      const [a = 0, b = 0] = middles.map((middle) => distance(middle, spot));
      return Math.abs(a - b) + this.rng.next() * 3;
    };
    const ranked = open
      .map((spot) => ({ spot, cost: uneven(spot) }))
      .sort((a, b) => a.cost - b.cost);
    const spot = ranked[0]?.spot ?? { x: 0, z: 0 };
    const lamp: Lamp = { id: this.nextId++, x: spot.x, z: spot.z, work: [0, 0] };
    this.lamps.push(lamp);
    return lamp;
  }

  step(dt: number): LadderEvent[] {
    if (this.finished) return [];
    const R = LADDER_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: LadderEvent[] = [];
    for (const ladder of this.ladders) this.carry(ladder, dt, events);
    const [first, second] = this.ladders;
    if (partRods(first.rod, second.rod, R.radius * 1.7) && now > this.clashAt + 0.8) {
      this.clashAt = now;
      events.push({ type: 'clash', at: rodPoint(first.rod, 0.5) });
    }
    for (const { rod } of this.ladders) blockRod(rod, R.crates, R.radius, R.halfX, R.halfZ);
    for (const lamp of [...this.lamps]) this.repair(lamp, dt, events);
    if (this.lamps.length < R.lamps && now >= this.growAt)
      events.push({ type: 'lamp', lamp: this.light() });
    return events;
  }

  private carry(ladder: Ladder, dt: number, events: LadderEvent[]): void {
    const R = LADDER_RULES;
    const { rod, side } = ladder;
    const hands = this.hands(side);
    for (const slot of hands)
      moveEnd(rod[this.endOf(slot)], this.stickOf(slot), this.bySize(side, R.speed) * dt);
    const [only] = hands;
    const share = hands.length > 1 || only === undefined ? 0.5 : this.endOf(only) === 'a' ? 0 : 1;
    let hit = false;
    for (let n = 0; n < 3; n++) {
      fixLength(rod, n === 0 ? share : 0.5);
      hit = blockRod(rod, R.crates, R.radius, R.halfX, R.halfZ) || hit;
    }
    fixLength(rod, 0.5);
    if (hit && !ladder.stuck) {
      for (const slot of hands) this.tally.count(slot, 'eckig');
      events.push({ type: 'knock', at: rodPoint(rod, 0.5) });
    }
    ladder.stuck = hit;
  }

  private repair(lamp: Lamp, dt: number, events: LadderEvent[]): void {
    const R = LADDER_RULES;
    for (const { rod, side } of this.ladders) {
      const under = distance(rodPoint(rod, 0.5), lamp) <= R.reach;
      const before = lamp.work[side];
      lamp.work[side] = under ? before + dt : Math.max(0, before - dt * 0.7);
      if (under && before === 0) events.push({ type: 'work', lamp });
      if (lamp.work[side] < R.fixS) continue;
      const points = this.clock.progress < R.lateAt ? R.worth[0] : R.worth[1];
      this.credit(side, points);
      for (const slot of this.hands(side)) this.tally.count(slot, 'lampe');
      this.lamps.splice(this.lamps.indexOf(lamp), 1);
      this.growAt = this.clock.time + R.growS;
      events.push({ type: 'fixed', lamp, side, points });
      return;
    }
  }
}
