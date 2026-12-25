/**
 * Logik von Einkaufswagen (rein, MG-132): Halle mit Regalen, zwei Kassen und Ware in den Gängen.
 * Der Wagen fährt entweder geschoben (wendig, langsam, voll noch langsamer) oder rollend (schnell,
 * fast ohne Lenkung, verliert Tempo). Wer zuerst genug abgegeben hat, gewinnt sofort.
 */
import {
  MatchRules,
  arenaLayout,
  bounceBlocks,
  bounceBounds,
  bouncePucks,
  clampStick,
  distance,
  driveVehicle,
  polar,
  randomInBounds,
  turnTowards,
  vehicleSpeed,
  type Block,
  type HighlightRule,
  type Vehicle,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const CART_RULES = {
  halfX: 7.4,
  halfZ: 5.2,
  radius: 0.62,
  /** So viele Punkte an der Kasse, dann ist der Einkauf fertig. */
  goal: 22,
  walk: { speed: 3.5, pull: 7, grip: 12, turn: 7 },
  /** Jede Ware im Wagen macht das Schieben so viel langsamer. */
  loadSlows: 0.07,
  roll: { speed: 8.8, turn: 0.45, friction: 0.5 },
  /** Anlauf, bevor man aufspringen kann (m/s), und das Tempo, bei dem man absteigt. */
  runUp: 1.7,
  stepOff: 2.6,
  capacity: 4,
  crash: 3.6,
  dizzyS: 0.7,
  ware: 11,
  golden: 0.2,
  spare: 0.9,
  till: { x: 6.3, half: 1.15 },
} as const;

const R = CART_RULES;
export const HALL = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
/** Regale: zwei lange Reihen und eins quer in der Mitte. */
export const SHELVES: readonly Block[] = [
  { x: -2.7, z: 2.3, halfX: 1.6, halfZ: 0.4 },
  { x: 2.7, z: 2.3, halfX: 1.6, halfZ: 0.4 },
  { x: -2.7, z: -2.3, halfX: 1.6, halfZ: 0.4 },
  { x: 2.7, z: -2.3, halfX: 1.6, halfZ: 0.4 },
  { x: 0, z: 0, halfX: 1.5, halfZ: 0.4 },
];
/** Kassen links und rechts. */
export const TILLS = [
  { x: -R.till.x, z: 0 },
  { x: R.till.x, z: 0 },
] as const;

export interface Ware {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  /** 1 oder (golden) 3 Punkte. */
  readonly worth: number;
}

export interface Cart extends Vehicle {
  readonly slot: Slot;
  stick: { x: number; y: number };
  riding: boolean;
  load: number[];
  dizzyUntil: number;
}

export type CartEvent =
  | { readonly type: 'ride' | 'off' | 'crash'; readonly slot: Slot }
  | { readonly type: 'load'; readonly slot: Slot; readonly ware: Ware }
  | { readonly type: 'pay'; readonly slot: Slot; readonly points: number }
  | { readonly type: 'done'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ritt', min: 4, text: (n, c) => `${n} rollt ${c}× durch die Halle.` },
  { kind: 'top', stat: 'rums', min: 2, text: (n, c) => `${n} räumt ${c}× das Regal um.` },
];

export class CartLogic extends MatchRules<'ritt' | 'rums'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly carts: Cart[];
  readonly ware: Ware[] = [];
  winner: Slot | null = null;
  private nextId = 0;
  private restockAt = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.carts = slots.map((slot, index) => ({
      ...{ slot, x: (index - (slots.length - 1) / 2) * 1.9, z: -4.1, vx: 0, vz: 0, heading: 0 },
      ...{ stick: { x: 0, y: 0 }, riding: false, load: [], dizzyUntil: 0 },
    }));
    while (this.ware.length < R.ware) this.restock();
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  cart(slot: Slot): Cart | undefined {
    return this.carts.find((cart) => cart.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const cart = this.cart(slot);
    if (cart) cart.stick = clampStick(x, y);
  }

  /** A: aufspringen, wenn der Anlauf reicht, sonst (rollend) abspringen. */
  press(slot: Slot): CartEvent | null {
    const cart = this.cart(slot);
    if (!cart || this.finished || this.dizzy(cart)) return null;
    if (cart.riding) return this.stepOff(cart);
    if (vehicleSpeed(cart).along < R.runUp) return null;
    cart.riding = true;
    cart.vx = Math.sin(cart.heading) * R.roll.speed;
    cart.vz = Math.cos(cart.heading) * R.roll.speed;
    this.tally.count(slot, 'ritt');
    return { type: 'ride', slot };
  }

  dizzy(cart: Cart): boolean {
    return this.clock.time < cart.dizzyUntil;
  }

  step(dt: number): CartEvent[] {
    if (this.finished) return [];
    const events: CartEvent[] = [];
    this.clock.tick(dt);
    if (this.ware.length < R.ware && this.clock.time >= this.restockAt) this.restock();
    for (const cart of this.carts) this.move(cart, dt, events);
    for (const { a, b, fromA, fromB } of bouncePucks(this.carts, R.radius * 2, 0.5)) {
      if (a.riding && fromA > R.crash) this.crash(b, events);
      if (b.riding && fromB > R.crash) this.crash(a, events);
    }
    for (const cart of this.carts) {
      this.collect(cart, events);
      this.pay(cart, events);
    }
    return events;
  }

  private move(cart: Cart, dt: number, events: CartEvent[]): void {
    const { slot, stick } = cart;
    if (cart.riding) {
      turnTowards(cart, stick, dt, R.roll.turn);
      driveVehicle(cart, 0, dt, { speed: 0, pull: R.roll.friction, grip: 8, turn: 0 });
    } else {
      const push = this.dizzy(cart) ? 0 : Math.hypot(stick.x, stick.y);
      if (push > 0) turnTowards(cart, stick, dt, R.walk.turn);
      const speed = R.walk.speed * (1 - cart.load.length * R.loadSlows);
      driveVehicle(cart, push, dt, { ...R.walk, speed });
    }
    const wall = bounceBounds(cart, HALL.bounds, R.radius, 0.3);
    const hit = Math.max(wall, bounceBlocks(cart, SHELVES, R.radius, 0.3));
    if (cart.riding && hit > R.crash) this.crash(cart, events);
    else if (cart.riding && vehicleSpeed(cart).along < R.stepOff) events.push(this.stepOff(cart));
    else if (cart.riding && hit > 0) cart.heading = Math.atan2(cart.vx, cart.vz);
    if (events.at(-1)?.type === 'crash') this.tally.count(slot, 'rums');
  }

  private stepOff(cart: Cart): CartEvent {
    cart.riding = false;
    cart.vx *= 0.35;
    cart.vz *= 0.35;
    return { type: 'off', slot: cart.slot };
  }

  /** Aufprall: benommen, und das zuletzt Geladene liegt wieder im Gang. */
  private crash(cart: Cart, events: CartEvent[]): void {
    if (this.dizzy(cart)) return;
    cart.riding = false;
    cart.dizzyUntil = this.clock.time + R.dizzyS;
    const worth = cart.load.pop();
    if (worth !== undefined) {
      const { x, z } = polar(this.rng.next() * Math.PI * 2, 1.5);
      const spot = { x: cart.x + x, z: cart.z + z, vx: 0, vz: 0 };
      bounceBounds(spot, HALL.bounds, 0.5, 0);
      bounceBlocks(spot, SHELVES, 0.5, 0);
      this.ware.push({ id: this.nextId++, x: spot.x, z: spot.z, worth });
    }
    events.push({ type: 'crash', slot: cart.slot });
  }

  private collect(cart: Cart, events: CartEvent[]): void {
    if (cart.load.length >= R.capacity || this.dizzy(cart)) return;
    const index = this.ware.findIndex((item) => distance(item, cart) < R.radius + 0.35);
    const ware = this.ware[index];
    if (!ware) return;
    this.ware.splice(index, 1);
    this.restockAt = this.clock.time + R.spare;
    cart.load.push(ware.worth);
    events.push({ type: 'load', slot: cart.slot, ware });
  }

  private pay(cart: Cart, events: CartEvent[]): void {
    if (cart.load.length === 0) return;
    const near = TILLS.some(
      ({ x, z }) => Math.abs(cart.x - x) < R.till.half && Math.abs(cart.z - z) < R.till.half,
    );
    if (!near) return;
    const { slot } = cart;
    const points = cart.load.reduce((sum, worth) => sum + worth, 0);
    cart.load = [];
    const total = Math.min(R.goal, this.board.get(slot) + points);
    this.board.set(slot, total);
    events.push({ type: 'pay', slot, points });
    if (total < R.goal || this.winner !== null) return;
    this.winner = slot;
    events.push({ type: 'done', slot });
  }

  /** Neue Ware: nicht im Regal, nicht an der Kasse und nicht direkt vor einem Wagen. */
  private restock(): void {
    this.restockAt = this.clock.time + R.spare;
    const area = { kind: 'rect', halfX: R.halfX - 0.8, halfZ: R.halfZ - 0.7 } as const;
    for (let attempt = 0; attempt < 24; attempt++) {
      const { x, z } = randomInBounds(() => this.rng.next(), area);
      const free =
        SHELVES.every(
          (s) => Math.abs(x - s.x) > s.halfX + 0.7 || Math.abs(z - s.z) > s.halfZ + 0.7,
        ) &&
        TILLS.every((till) => distance(till, { x, z }) > 2) &&
        this.carts.every((cart) => distance(cart, { x, z }) > 1.4) &&
        this.ware.every((item) => distance(item, { x, z }) > 1.1);
      if (!free) continue;
      const worth = this.rng.next() < R.golden ? 3 : 1;
      this.ware.push({ id: this.nextId++, x, z, worth });
      return;
    }
  }
}
