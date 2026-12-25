/**
 * Logik des Ameisen-Picknicks (rein, MG-183): Ameisen laufen zur Decke, packen Essen und tragen es
 * zum Feldrand. A pustet nach vorn: Getroffene Ameisen lassen alles fallen und rennen weg. Essen im
 * Gras hebt man beim Darüberlaufen auf und legt es auf der Decke wieder ab. B isst es stattdessen
 * auf. Das bringt sofort Punkte, macht aber kurz träge, und das Stück fehlt am Ende.
 */
import {
  aheadOf,
  bestOf,
  CoopRules,
  type PerCrew,
  createWalker,
  distance,
  keepApart,
  nearestWithin,
  setWalkerStick,
  stepWalker,
  strollRules,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PICNIC_RULES = {
  halfX: 7.4,
  halfZ: 4.4,
  /** Decke in der Mitte. */
  rugX: 3.3,
  rugZ: 2.1,
  body: 0.4,
  walk: 5.4,
  /** Tempo mit vollem Bauch. */
  fullWalk: 3.2,
  fullS: 1.6,
  food: [12, 15, 18],
  puffS: 0.55,
  puffR: 2.3,
  /** Halber Öffnungswinkel des Pustens. */
  puffAngle: 0.8,
  antWalk: [2, 3],
  /** Tempo mit Essen auf dem Rücken. */
  loaded: 0.72,
  fleeWalk: 6,
  fleeS: 0.9,
  pickR: 0.75,
  /** Sekunden je Ameise, am Anfang und am Ende (zu zweit, dritt, viert). */
  every: [
    [1.05, 0.6],
    [0.72, 0.4],
    [0.6, 0.34],
  ] as PerCrew<readonly [number, number]>,
  maxAnts: 20,
  shoo: 1,
  saved: 3,
  snack: 3,
} as const;

/** Sorten: Kuchen, Erdbeere, Käse, Brezel. */
export const FOOD_KINDS = 4;

export interface Food extends Point {
  readonly id: number;
  readonly kind: number;
  x: number;
  z: number;
  /** Auf der Decke, im Gras, bei einer Ameise oder in einer Hand. */
  at: 'decke' | 'gras' | 'ameise' | 'hand';
  /** Platz auf der Decke, dort liegt es wieder. */
  readonly home: Point;
}

export interface Ant extends Point {
  readonly id: number;
  x: number;
  z: number;
  heading: number;
  food: Food | null;
  fleeUntil: number;
  /** Feldrand, an dem sie herkommt und verschwindet. */
  readonly hole: Point;
}

export interface Guest extends WalkerState {
  readonly slot: Slot;
  puffAt: number;
  fullUntil: number;
  food: Food | null;
}

export type PicnicEvent =
  | { readonly type: 'puff' | 'saved' | 'snack' | 'pick'; readonly who: Guest }
  | { readonly type: 'shoo' | 'stolen' | 'grab'; readonly ant: Ant };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'genascht', min: 2, text: (name, n) => `${name} nascht ${n} Leckereien.` },
  { kind: 'top', stat: 'gerettet', min: 2, text: (name, n) => `${name} rettet ${n} Leckereien.` },
  { kind: 'top', stat: 'gepustet', min: 5, text: (name, n) => `${name} pustet ${n} Ameisen weg.` },
];

export class PicnicLogic extends CoopRules<'genascht' | 'gerettet' | 'gepustet'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Übrig';
  protected override readonly sinks = true;
  protected readonly goals = [
    [4, 7, 10],
    [4, 8, 12],
    [5, 10, 15],
  ] as const;
  readonly guests: readonly Guest[];
  readonly ants: Ant[] = [];
  readonly foods: Food[];
  private nextAt = 0.6;
  private nextId = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.guests = slots.map((slot, n) => ({
      ...{ slot, puffAt: -9, fullUntil: 0, food: null },
      ...createWalker(n % 2 ? 4.4 : -4.4, n < 2 ? 1.4 : -1.4, n % 2 ? Math.PI / 2 : -Math.PI / 2),
    }));
    const count = this.perCrew(PICNIC_RULES.food);
    this.foods = Array.from({ length: count }, (_, id): Food => {
      const home = {
        x: ((id % 6) - 2.5) * 1.02 + (rng.next() - 0.5) * 0.3,
        z: (Math.floor(id / 6) - (Math.ceil(count / 6) - 1) / 2) * 1.2 + (rng.next() - 0.5) * 0.3,
      };
      return { id, kind: (id * 3 + Math.floor(id / 6)) % FOOD_KINDS, ...home, at: 'decke', home };
    });
  }

  /** Was noch da ist: auf der Decke oder in einer Hand. */
  get shared(): number {
    return this.foods.filter(({ at }) => at === 'decke' || at === 'hand').length;
  }

  guest(slot: Slot): Guest | undefined {
    return this.guests.find((who) => who.slot === slot);
  }

  onRug({ x, z }: Point): boolean {
    return Math.abs(x) <= PICNIC_RULES.rugX && Math.abs(z) <= PICNIC_RULES.rugZ;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.guest(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  puff(slot: Slot): PicnicEvent[] {
    const R = PICNIC_RULES;
    const who = this.guest(slot);
    const now = this.clock.time;
    if (!who || now < who.puffAt + R.puffS) return [];
    who.puffAt = now;
    const events: PicnicEvent[] = [{ type: 'puff', who }];
    for (const ant of this.ants) {
      const gap = distance(ant, who);
      if (now < ant.fleeUntil || gap > R.puffR) continue;
      const turn = Math.atan2(ant.x - who.x, ant.z - who.z) - who.heading;
      if (gap > 0.8 && Math.cos(turn) < Math.cos(R.puffAngle)) continue;
      if (ant.food) Object.assign(ant.food, { at: 'gras', x: ant.x, z: ant.z });
      ant.food = null;
      ant.fleeUntil = now + R.fleeS;
      ant.heading = Math.atan2(ant.x - who.x, ant.z - who.z);
      this.board.add(slot, R.shoo);
      this.tally.count(slot, 'gepustet');
      events.push({ type: 'shoo', ant });
    }
    return events;
  }

  snack(slot: Slot): PicnicEvent | null {
    const who = this.guest(slot);
    if (!who?.food) return null;
    this.foods.splice(this.foods.indexOf(who.food), 1);
    who.food = null;
    who.fullUntil = this.clock.time + PICNIC_RULES.fullS;
    this.board.add(slot, PICNIC_RULES.snack);
    this.tally.count(slot, 'genascht');
    return { type: 'snack', who };
  }

  step(dt: number): PicnicEvent[] {
    if (this.finished) return [];
    const R = PICNIC_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: PicnicEvent[] = [];
    const field = { kind: 'rect', halfX: R.halfX - 0.4, halfZ: R.halfZ - 0.4 } as const;
    for (const who of this.guests)
      stepWalker(who, dt, now, strollRules(now < who.fullUntil ? R.fullWalk : R.walk), field);
    keepApart(this.guests, R.body, field);
    for (const who of this.guests) {
      const { food } = who;
      if (!food) {
        const found = nearestWithin(this.foods, who, R.pickR, ({ at }) => at === 'gras');
        if (!found) continue;
        found.at = 'hand';
        who.food = found;
        events.push({ type: 'pick', who });
      } else if (this.onRug(who)) {
        Object.assign(food, { at: 'decke', ...food.home });
        who.food = null;
        this.board.add(who.slot, R.saved);
        this.tally.count(who.slot, 'gerettet');
        events.push({ type: 'saved', who });
      } else Object.assign(food, aheadOf(who, 0.55));
    }
    for (const ant of [...this.ants]) this.crawl(ant, dt, now, events);
    if (now >= this.nextAt) {
      const [slow, fast] = this.perCrew(R.every);
      this.nextAt = now + slow + (fast - slow) * this.clock.progress;
      if (this.ants.length < R.maxAnts && this.clock.fitsBeforeEnd(3)) this.hatch();
    }
    return events;
  }

  private crawl(ant: Ant, dt: number, now: number, events: PicnicEvent[]): void {
    const R = PICNIC_RULES;
    const [slow, fast] = R.antWalk;
    const walk = slow + (fast - slow) * this.clock.progress;
    if (now < ant.fleeUntil) {
      ant.x += Math.sin(ant.heading) * R.fleeWalk * dt;
      ant.z += Math.cos(ant.heading) * R.fleeWalk * dt;
      if (Math.abs(ant.x) > R.halfX || Math.abs(ant.z) > R.halfZ) this.leave(ant);
      return;
    }
    const snack = ant.food
      ? undefined
      : bestOf(
          this.foods.filter(({ at }) => at === 'decke' || at === 'gras'),
          // Jede Ameise hat ihren eigenen Geschmack, damit nicht alle dasselbe wollen.
          (food) => -distance(food, ant) - ((food.id * 7 + ant.id * 5) % 11) * 0.35,
        );
    const goal = ant.food ? ant.hole : snack;
    if (!goal) return;
    const gap = distance(goal, ant);
    ant.heading = Math.atan2(goal.x - ant.x, goal.z - ant.z);
    const pace = Math.min(gap, walk * (ant.food ? R.loaded : 1) * dt);
    ant.x += Math.sin(ant.heading) * pace;
    ant.z += Math.cos(ant.heading) * pace;
    if (ant.food) {
      Object.assign(ant.food, { x: ant.x, z: ant.z });
      if (gap > 0.15) return;
      this.foods.splice(this.foods.indexOf(ant.food), 1);
      this.leave(ant);
      events.push({ type: 'stolen', ant });
    } else if (gap <= 0.2 && snack) {
      snack.at = 'ameise';
      ant.food = snack;
      events.push({ type: 'grab', ant });
    }
  }

  private leave(ant: Ant): void {
    this.ants.splice(this.ants.indexOf(ant), 1);
  }

  private hatch(): void {
    const R = PICNIC_RULES;
    const { rng } = this;
    // Nicht aus der Ecke hinten links, dort liegt die Anzeige.
    const wide = rng.next() < 0.5;
    const along = rng.next() * 1.7 - 0.85;
    const side = rng.next() < 0.5 ? -1 : 1;
    const hole = wide
      ? { x: along * R.halfX, z: side * R.halfZ }
      : { x: side * R.halfX, z: along * R.halfZ };
    if (hole.z > R.halfZ * 0.5 && hole.x < -R.halfX * 0.3) hole.z = -hole.z;
    this.ants.push({
      ...{ id: this.nextId++, ...hole, hole, heading: 0 },
      ...{ food: null, fleeUntil: 0 },
    });
  }
}
