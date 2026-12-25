/**
 * Logik des Weichenstellers (rein, MG-187): Züge fahren an allen Weichen vorbei zum Tunnel. A stellt
 * die eigene Weiche um. Biegt der eigene Zug ab, gibt es Punkte für einen selbst und einen
 * Fahrgastzug für alle. Ein fremder Zug bringt einen Punkt, blockiert den Bahnhof und fehlt der
 * Gruppe. Der goldene Zug lohnt sich für jede einzelne Person, soll aber durchfahren. Alle paar
 * Sekunden rücken alle eine Weiche weiter.
 */
import { CoopRules, shuffled, type HighlightRule, type PerCrew } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RAIL_RULES = {
  from: -9,
  tunnel: 8.4,
  speed: [3.1, 4.6],
  every: [1.75, 1.15],
  /** Weichen von links nach rechts (zu zweit, dritt, viert). */
  points: [
    [-2.4, 2.8],
    [-3.8, 0, 3.8],
    [-4.6, -1.4, 1.8, 5],
  ] as PerCrew<readonly number[]>,
  goldEvery: 7,
  own: 3,
  foreign: 1,
  gold: 4,
  goldShared: 2,
  /** So lange ist der Bahnhof nach einem fremden Zug voll. */
  jamS: 2.8,
  swapS: 11,
  sidingS: 0.9,
} as const;

export interface Train {
  readonly id: number;
  /** Wem der Zug gehört, `null` = goldener Zug. */
  readonly owner: Slot | null;
  x: number;
}

/** Abgebogener Zug auf dem Weg zum Bahnhof. */
export interface Parked {
  readonly id: number;
  readonly owner: Slot | null;
  readonly place: number;
  readonly at: number;
}

export interface Junction {
  readonly place: number;
  readonly x: number;
  slot: Slot;
  open: boolean;
  jamUntil: number;
}

export type RailEvent =
  | { readonly type: 'flip' | 'jammed'; readonly at: Junction }
  | { readonly type: 'own' | 'foreign' | 'gold'; readonly at: Junction; readonly train: Train }
  | { readonly type: 'through'; readonly train: Train }
  | { readonly type: 'swap' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'eigene', min: 3, text: (name, n) => `${name} empfängt ${n} eigene Züge.` },
  { kind: 'top', stat: 'fremde', min: 2, text: (name, n) => `${name} leitet ${n} fremde Züge um.` },
  { kind: 'top', stat: 'gold', min: 1, text: (name) => `${name} schnappt sich den goldenen Zug.` },
];

export class RailLogic extends CoopRules<'eigene' | 'fremde' | 'gold'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Pünktlich';
  protected readonly goals = [
    [8, 15, 22],
    [8, 15, 22],
    [8, 15, 22],
  ] as const;
  readonly junctions: readonly Junction[];
  readonly trains: Train[] = [];
  readonly parked: Parked[] = [];
  swapAt: number = RAIL_RULES.swapS;
  private arrived = 0;
  private nextAt = 0.3;
  private nextId = 0;
  private bag: Slot[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const xs = this.perCrew(RAIL_RULES.points);
    this.junctions = slots.map((slot, place) => ({
      ...{ place, x: xs[place] ?? 0, slot },
      ...{ open: false, jamUntil: 0 },
    }));
  }

  get shared(): number {
    return this.arrived;
  }

  junction(slot: Slot): Junction | undefined {
    return this.junctions.find((at) => at.slot === slot);
  }

  get speed(): number {
    const [slow, fast] = RAIL_RULES.speed;
    return slow + (fast - slow) * this.clock.progress;
  }

  press(slot: Slot): RailEvent | null {
    const at = this.junction(slot);
    if (!at) return null;
    if (this.clock.time < at.jamUntil) return { type: 'jammed', at };
    at.open = !at.open;
    return { type: 'flip', at };
  }

  step(dt: number): RailEvent[] {
    if (this.finished) return [];
    const R = RAIL_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: RailEvent[] = [];
    const way = this.speed * dt;
    for (const train of [...this.trains]) {
      const before = train.x;
      train.x += way;
      const at = this.junctions.find(({ open, x }) => open && before < x && train.x >= x);
      if (at) {
        this.trains.splice(this.trains.indexOf(train), 1);
        events.push(this.turnOff(train, at, now));
      } else if (train.x >= R.tunnel) {
        this.trains.splice(this.trains.indexOf(train), 1);
        if (train.owner === null) this.arrived += R.goldShared;
        events.push({ type: 'through', train });
      }
    }
    while ((this.parked[0]?.at ?? now) < now - R.sidingS - 0.8) this.parked.shift();
    if (now >= this.swapAt && this.clock.fitsBeforeEnd(5)) {
      this.swapAt = now + R.swapS;
      const last = this.junctions.at(-1)?.slot ?? 1;
      for (let place = this.junctions.length - 1; place >= 0; place--) {
        const at = this.junctions[place];
        if (at)
          Object.assign(at, {
            slot: this.junctions[place - 1]?.slot ?? last,
            open: false,
            jamUntil: 0,
          });
      }
      events.push({ type: 'swap' });
    }
    if (now >= this.nextAt) {
      const [slow, fast] = R.every;
      this.nextAt = now + slow + (fast - slow) * this.clock.progress;
      this.depart();
    }
    return events;
  }

  private turnOff(train: Train, at: Junction, now: number): RailEvent {
    const R = RAIL_RULES;
    at.open = false;
    this.parked.push({ id: train.id, owner: train.owner, place: at.place, at: now });
    if (train.owner === at.slot) {
      this.arrived++;
      this.board.add(at.slot, R.own);
      this.tally.count(at.slot, 'eigene');
      return { type: 'own', at, train };
    }
    const golden = train.owner === null;
    this.board.add(at.slot, golden ? R.gold : R.foreign);
    this.tally.count(at.slot, golden ? 'gold' : 'fremde');
    at.jamUntil = now + R.jamS;
    return { type: golden ? 'gold' : 'foreign', at, train };
  }

  private depart(): void {
    const id = this.nextId++;
    if (id % RAIL_RULES.goldEvery === RAIL_RULES.goldEvery - 2) {
      this.trains.push({ id, owner: null, x: RAIL_RULES.from });
      return;
    }
    if (this.bag.length === 0) this.bag = shuffled([...this.slots, ...this.slots], this.rng);
    this.trains.push({ id, owner: this.bag.shift() ?? 1, x: RAIL_RULES.from });
  }
}
