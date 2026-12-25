/**
 * Logik von Zoofütterung (rein, MG-160): fünf Gehege nebeneinander, davor schwingt der Affe. Ein
 * Wurf fliegt mit fester Flugzeit zum Zielpunkt und kreuzt auf halbem Weg die Ebene des Seils.
 * Tiere, die lange warten, zahlen mehr.
 */
import {
  Flights,
  MatchRules,
  createAim,
  setAimStick,
  stepAim,
  type AimState,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ZOO_RULES = {
  pens: 5,
  penGap: 2.6,
  /** Sorten: Banane (nur für den Affen und das Nilpferd …), Fisch, Möhre, Fleisch. */
  foods: 4,
  banana: 0,
  aimSpeed: 8,
  halfX: 5.9,
  flightS: 0.75,
  /** Hier (Anteil der Flugzeit) kreuzt der Wurf die Bahn des Affen. */
  monkeyShare: 0.55,
  monkeyReach: 0.75,
  /** Schwung des Affen: halbe Weite und Dauer hin und zurück (s). */
  swing: 5.2,
  swingS: 4.6,
  /** Nach einer Banane macht er so lange Pause (s). */
  fullS: 4.5,
  hit: 1,
  reloadS: 0.5,
  swapS: 0.45,
  /** Pause, bis sich ein Tier wieder etwas wünscht (s). */
  chewS: 1.3,
  fed: 3,
  /** Wer länger als so viele Sekunden wartet, zahlt drauf. */
  hungryS: 6,
  hungry: 3,
  treat: 4,
  wrong: 1,
} as const;

const R = ZOO_RULES;
export const penX = (pen: number): number => (pen - (R.pens - 1) / 2) * R.penGap;
const RANGE = { minX: -R.halfX, maxX: R.halfX, minY: 0, maxY: 0 } as const;

export interface Pen {
  readonly index: number;
  want: number;
  /** Wünscht sich ab dann etwas. */
  since: number;
}

export interface Keeper {
  readonly slot: Slot;
  /** Standplatz (x). */
  readonly x: number;
  readonly aim: AimState;
  /** Futter in der Hand und das nächste im Eimer. */
  food: number;
  next: number;
  readyAt: number;
}

export interface Meal {
  readonly food: number;
  readonly fromX: number;
  readonly toX: number;
}

export interface ZooEvent {
  readonly type: 'throw' | 'swap' | 'fed' | 'wrong' | 'miss' | 'steal' | 'treat';
  readonly slot: Slot;
  readonly x: number;
  readonly food: number;
  readonly points: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'affe',
    min: 2,
    text: (n, c) => `${n} füttert ${c}× aus Versehen den Affen.`,
  },
  { kind: 'top', stat: 'banane', min: 2, text: (n, c) => `${n} besticht den Affen ${c}×.` },
];

export class ZooLogic extends MatchRules<'affe' | 'banane'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pens: Pen[];
  readonly keepers: Keeper[];
  readonly flights = new Flights<Meal>();
  /** Bis dahin ist der Affe satt. */
  fullUntil = 0;
  /** Eigene Uhr des Affen: Sie steht, solange er isst. */
  private swung: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.pens = Array.from({ length: R.pens }, (_, index) => ({ index, want: 0, since: 0 }));
    for (const pen of this.pens) pen.want = this.wish(-1);
    this.keepers = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 2.7;
      const [food, next] = [this.draw(), this.draw()];
      return { slot, x, aim: createAim(slot, x, 0), food, next, readyAt: 0 };
    });
    this.swung = rng.next() * R.swingS;
  }

  keeper(slot: Slot): Keeper | undefined {
    return this.keepers.find((keeper) => keeper.slot === slot);
  }

  get full(): boolean {
    return this.clock.time < this.fullUntil;
  }

  /** Wo der Affe in `ahead` Sekunden hängt (x), solange er schwingt. */
  monkeyX(ahead = 0): number {
    return Math.sin(((this.swung + ahead) / R.swingS) * Math.PI * 2) * R.swing;
  }

  steer(slot: Slot, x: number): null {
    const keeper = this.keeper(slot);
    if (keeper) setAimStick(keeper.aim, x, 0);
    return null;
  }

  toss(slot: Slot): ZooEvent | null {
    const keeper = this.keeper(slot);
    const now = this.clock.time;
    if (!keeper || this.finished || now < keeper.readyAt) return null;
    const { aim, food, x } = keeper;
    this.flights.launch(slot, now, R.flightS, { food, fromX: x, toX: aim.x });
    keeper.food = keeper.next;
    keeper.next = this.draw();
    keeper.readyAt = now + R.reloadS;
    return { type: 'throw', slot, x, food, points: 0 };
  }

  /** B: Hand und Eimer tauschen, was in der Hand war, wandert ganz nach hinten. */
  swap(slot: Slot): ZooEvent | null {
    const keeper = this.keeper(slot);
    const now = this.clock.time;
    if (!keeper || this.finished || now < keeper.readyAt) return null;
    const { food, x } = keeper;
    keeper.food = keeper.next;
    keeper.next = this.draw(food);
    keeper.readyAt = now + R.swapS;
    return { type: 'swap', slot, x, food, points: 0 };
  }

  step(dt: number): ZooEvent[] {
    if (this.finished) return [];
    const events: ZooEvent[] = [];
    const before = this.clock.time;
    this.clock.tick(dt);
    const now = this.clock.time;
    if (!this.full) this.swung += dt;
    for (const { aim } of this.keepers) stepAim(aim, dt, R.aimSpeed, RANGE);
    for (const meal of [...this.flights.list]) {
      const cross = meal.thrownAt + R.flightS * R.monkeyShare;
      if (this.full || before >= cross || now < cross) continue;
      const x = meal.fromX + (meal.toX - meal.fromX) * R.monkeyShare;
      if (Math.abs(x - this.monkeyX()) > R.monkeyReach) continue;
      this.flights.list.splice(this.flights.list.indexOf(meal), 1);
      events.push(this.snatch(meal.slot, meal.food));
    }
    for (const { food, slot, toX } of this.flights.land(now)) {
      const pen = this.pens.find(({ index }) => Math.abs(penX(index) - toX) < R.hit);
      if (!pen) events.push({ type: 'miss', slot, x: toX, food, points: 0 });
      else events.push(this.feed(pen, slot, food));
    }
    return events;
  }

  private snatch(slot: Slot, food: number): ZooEvent {
    const x = this.monkeyX();
    if (food !== R.banana) {
      this.tally.count(slot, 'affe');
      return { type: 'steal', slot, x, food, points: 0 };
    }
    this.fullUntil = this.clock.time + R.fullS;
    this.tally.count(slot, 'banane');
    this.board.add(slot, R.treat);
    return { type: 'treat', slot, x, food, points: R.treat };
  }

  private feed(pen: Pen, slot: Slot, food: number): ZooEvent {
    const now = this.clock.time;
    const x = penX(pen.index);
    if (now < pen.since) return { type: 'miss', slot, x, food, points: 0 };
    if (food !== pen.want) {
      this.board.add(slot, -R.wrong);
      return { type: 'wrong', slot, x, food, points: -R.wrong };
    }
    const points = R.fed + (now - pen.since > R.hungryS ? R.hungry : 0);
    this.board.add(slot, points);
    pen.want = this.wish(pen.want);
    pen.since = now + R.chewS;
    return { type: 'fed', slot, x, food, points };
  }

  /** Tiere wünschen sich nie eine Banane, die ist für den Affen. */
  private wish(not: number): number {
    const kinds = Array.from({ length: R.foods }, (_, n) => n).filter(
      (kind) => kind !== R.banana && kind !== not,
    );
    return kinds[Math.floor(this.rng.next() * kinds.length)] ?? 1;
  }

  private draw(not = -1): number {
    const kinds = Array.from({ length: R.foods }, (_, n) => n).filter((kind) => kind !== not);
    return kinds[Math.floor(this.rng.next() * kinds.length)] ?? 1;
  }
}
