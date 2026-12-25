/**
 * Logik der Wurm-Fütterung (rein, MG-189): Auf der Insel liegen drei Sorten Früchte. Im Laufen
 * sammelt man bis zu drei ein, A wirft alle auf einmal zum Wurm. Er mag immer nur eine Sorte und
 * taucht nach jedem Wunsch woanders auf. Drei passende Früchte zusammen bringen viel mehr als drei
 * einzelne, aber der Hunger wächst die ganze Zeit. Ist er zu groß, beißt der Wurm in die Insel.
 */
import {
  CoopRules,
  type PerCrew,
  createWalker,
  distance,
  isStunned,
  keepApart,
  nearestWithin,
  polar,
  randomInCircle,
  setWalkerStick,
  stepWalker,
  strollRules,
  stunWalker,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const WORM_RULES = {
  radius: 5.4,
  /** So viel nimmt jeder Biss, kleiner als `smallest` wird die Insel nicht. */
  bite: 0.5,
  smallest: 3.6,
  body: 0.4,
  walk: 4.9,
  fruits: [10, 12, 14],
  most: 3,
  pickR: 0.62,
  throwR: 4.4,
  throwS: 0.5,
  /** Punkte für 1, 2 oder 3 passende Früchte auf einmal. */
  points: [0, 2, 5, 9],
  spitS: 0.9,
  /** Hunger je s am Anfang und am Ende (zu zweit, dritt, viert); eine Frucht stillt `fill`. */
  hunger: [
    [7, 11],
    [10, 16],
    [13, 21],
  ] as PerCrew<readonly [number, number]>,
  fill: 8,
  afterBite: 45,
  wishS: [7.5, 5.8],
  biteCost: 3,
  /** Auftauchstellen (Grad), nicht hinter der Anzeige. */
  spots: [-20, 25, 65, 100, 200],
} as const;

export const FRUIT_KINDS = 3;

export interface Fruit extends Point {
  readonly id: number;
  readonly kind: number;
  readonly freshAt: number;
}

export interface Feeder extends WalkerState {
  readonly slot: Slot;
  pocket: number[];
}

export interface Meal {
  readonly id: number;
  readonly slot: Slot;
  readonly kinds: readonly number[];
  readonly from: Point;
  readonly to: Point;
  readonly start: number;
}

export type WormEvent =
  | { readonly type: 'pick' | 'throw' | 'drop' | 'spit'; readonly who: Feeder }
  | { readonly type: 'fed'; readonly who: Feeder; readonly count: number }
  | { readonly type: 'wish' | 'bite' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'menue',
    min: 1,
    text: (name, n) => `${name} serviert ${n}× ein Dreier-Menü.`,
  },
  { kind: 'top', stat: 'frucht', min: 5, text: (name, n) => `${name} verfüttert ${n} Früchte.` },
  { kind: 'top', stat: 'bespuckt', min: 2, text: (name, n) => `${name} wird ${n}× bespuckt.` },
];

export class WormLogic extends CoopRules<'menue' | 'frucht' | 'bespuckt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Gefressen';
  protected readonly goals = [
    [24, 38, 48],
    [34, 54, 68],
    [44, 68, 86],
  ] as const;
  readonly feeders: readonly Feeder[];
  readonly fruits: Fruit[] = [];
  readonly meals: Meal[] = [];
  /** 100 = satt, 0 = beißt zu. */
  belly = 80;
  radius: number = WORM_RULES.radius;
  wish = 0;
  spot = 1;
  bites = 0;
  biteAt = -9;
  wishAt: number = WORM_RULES.wishS[0];
  private fed = 0;
  private nextId = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.feeders = slots.map((slot, n) => ({
      ...{ slot, pocket: [] },
      ...createWalker((n - (slots.length - 1) / 2) * 1.6, -1),
    }));
    this.wish = Math.floor(rng.next() * FRUIT_KINDS);
    for (let n = 0; n < this.perCrew(WORM_RULES.fruits); n++) this.grow(n % FRUIT_KINDS, -9);
  }

  get shared(): number {
    return this.fed;
  }

  feeder(slot: Slot): Feeder | undefined {
    return this.feeders.find((who) => who.slot === slot);
  }

  /** Maul des Wurms, knapp hinter der Kante. */
  get mouth(): Point {
    return polar(((WORM_RULES.spots[this.spot] ?? 0) * Math.PI) / 180, this.radius + 0.7);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.feeder(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): WormEvent | null {
    const R = WORM_RULES;
    const who = this.feeder(slot);
    const now = this.clock.time;
    if (!who || who.pocket.length === 0 || isStunned(who, now)) return null;
    const kinds = who.pocket;
    who.pocket = [];
    if (distance(who, this.mouth) > R.throwR) {
      for (const [n, kind] of kinds.entries()) {
        const at = polar(who.heading + Math.PI / 2 + (n - 1) * 0.9, 0.5);
        this.fruits.push({
          ...{ id: this.nextId++, kind, freshAt: now + 1.2 },
          ...this.inside({ x: who.x + at.x, z: who.z + at.z }),
        });
      }
      this.thin();
      return { type: 'drop', who };
    }
    const from = { x: who.x, z: who.z };
    this.meals.push({ id: this.nextId++, slot, kinds, from, to: this.mouth, start: now });
    return { type: 'throw', who };
  }

  step(dt: number): WormEvent[] {
    if (this.finished) return [];
    const R = WORM_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: WormEvent[] = [];
    const island = { kind: 'circle', radius: this.radius - 0.35 } as const;
    for (const who of this.feeders) {
      stepWalker(who, dt, now, strollRules(R.walk), island);
      if (who.pocket.length >= R.most || isStunned(who, now)) continue;
      const found = nearestWithin(this.fruits, who, R.pickR, ({ freshAt }) => now >= freshAt);
      if (!found) continue;
      this.fruits.splice(this.fruits.indexOf(found), 1);
      who.pocket.push(found.kind);
      events.push({ type: 'pick', who });
      this.grow(found.kind, now + 0.8);
    }
    keepApart(this.feeders, R.body, island);
    for (const meal of [...this.meals]) {
      if (now < meal.start + R.throwS) continue;
      this.meals.splice(this.meals.indexOf(meal), 1);
      this.eat(meal, now, events);
    }
    const [calm, greedy] = this.perCrew(R.hunger);
    this.belly -= (calm + (greedy - calm) * this.clock.progress) * dt;
    if (this.belly <= 0) this.bite(now, events);
    if (now >= this.wishAt) {
      const [slow, fast] = R.wishS;
      this.wishAt = now + slow + (fast - slow) * this.clock.progress;
      this.wish = (this.wish + 1 + Math.floor(this.rng.next() * (FRUIT_KINDS - 1))) % FRUIT_KINDS;
      this.spot =
        (this.spot + 1 + Math.floor(this.rng.next() * (R.spots.length - 1))) % R.spots.length;
      events.push({ type: 'wish' });
    }
    return events;
  }

  private eat(meal: Meal, now: number, events: WormEvent[]): void {
    const R = WORM_RULES;
    const who = this.feeder(meal.slot);
    if (!who) return;
    const count = meal.kinds.filter((kind) => kind === this.wish).length;
    if (count > 0) {
      this.fed += count;
      this.belly = Math.min(100, this.belly + R.fill * count);
      this.board.add(meal.slot, R.points[count] ?? 0);
      this.tally.count(meal.slot, 'frucht', count);
      if (count === R.most) this.tally.count(meal.slot, 'menue');
      events.push({ type: 'fed', who, count });
    }
    if (count === meal.kinds.length) return;
    stunWalker(who, now, R.spitS);
    this.tally.count(meal.slot, 'bespuckt');
    events.push({ type: 'spit', who });
  }

  private bite(now: number, events: WormEvent[]): void {
    const R = WORM_RULES;
    this.bites++;
    this.biteAt = now;
    this.belly = R.afterBite;
    this.fed = Math.max(0, this.fed - R.biteCost);
    this.radius = Math.max(R.smallest, this.radius - R.bite);
    for (const [n, fruit] of this.fruits.entries())
      this.fruits[n] = { ...fruit, ...this.inside(fruit) };
    events.push({ type: 'bite' });
  }

  /** Sonst liegt die Insel irgendwann voll: Von jeder Sorte verdirbt das Älteste zu viel. */
  private thin(): void {
    const most = this.perCrew(WORM_RULES.fruits) / FRUIT_KINDS + 3;
    for (let kind = 0; kind < FRUIT_KINDS; kind++) {
      const same = this.fruits.filter((fruit) => fruit.kind === kind);
      for (const old of same.slice(0, Math.max(0, Math.ceil(same.length - most))))
        this.fruits.splice(this.fruits.indexOf(old), 1);
    }
  }

  private inside(at: Point): Point {
    const far = Math.hypot(at.x, at.z);
    const most = this.radius - 0.55;
    return far > most ? { x: (at.x / far) * most, z: (at.z / far) * most } : at;
  }

  private grow(kind: number, freshAt: number): void {
    let at: Point = { x: 0, z: 0 };
    for (let tries = 0; tries < 6; tries++) {
      at = randomInCircle(() => this.rng.next(), this.radius - 0.7);
      const crowded = this.fruits.some((fruit) => distance(fruit, at) < 1.1);
      if (!crowded && this.feeders.every((who) => distance(who, at) > 1.3)) break;
    }
    this.fruits.push({ id: this.nextId++, kind, freshAt, ...at });
  }
}
