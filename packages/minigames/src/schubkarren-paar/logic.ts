/**
 * Logik vom Schubkarren-Paar (rein, MG-172): Zwei Leute steuern eine Karre, jede Person nur eine
 * Achse. Heu wird beim Drüberfahren aufgeladen und im eigenen Stall abgeladen, danach tauschen die
 * Aufgaben. Prallen die Karren zusammen, verliert die langsamere einen Ballen.
 */
import {
  bouncePucks,
  distance,
  otherSide,
  PairRules,
  pushOutOf,
  type Crews,
  type HighlightRule,
  type Point,
  type Puck,
  type Side,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BARROW_RULES = {
  halfX: 7.4,
  halfZ: 4.1,
  cartR: 0.75,
  /** Tempo bei vollem Stick auf beiden Achsen, je Größe der Seite. */
  speed: [4, 4.25, 4.6],
  /** Wie schnell die Karre dem Stick folgt (1/s); jeder Ballen macht sie träger und lahmer. */
  grip: 4.2,
  loadGrip: 0.45,
  loadSlow: 0.07,
  hold: 4,
  bales: 6,
  growS: 1.6,
  stables: [
    { x: -6.3, z: 0 },
    { x: 6.3, z: 0 },
  ],
  stableR: 1.25,
  stumps: [
    { x: -2.6, z: 2 },
    { x: 2.6, z: -2 },
    { x: 0, z: 0 },
  ],
  stumpR: 0.55,
  /** Punkte einer Fuhre mit 1 … 4 Ballen. */
  worth: [2, 5, 9, 14],
  /** Ab diesem Tempo fällt beim Zusammenstoß ein Ballen herunter. */
  crash: 3.2,
  crashRestS: 1,
} as const;

export interface Cart extends Puck {
  readonly side: Side;
  heading: number;
  load: number;
  /** Fuhren bisher; danach richtet sich, wer welche Achse hat. */
  trips: number;
  safeUntil: number;
}

export interface Bale extends Point {
  readonly id: number;
}

export type BarrowEvent =
  | { readonly type: 'load' | 'drop'; readonly cart: Cart }
  | { readonly type: 'home'; readonly cart: Cart; readonly bales: number }
  | { readonly type: 'bump'; readonly at: Point };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'voll', min: 2, text: (name, n) => `${name} fährt ${n}× mit voller Karre.` },
  { kind: 'top', stat: 'verloren', min: 2, text: (name, n) => `${name} verliert ${n} Ballen Heu.` },
  {
    kind: 'top',
    stat: 'heu',
    min: 3,
    text: (name, n) => `${name} bringt ${n} Ballen in den Stall.`,
  },
];

export class BarrowLogic extends PairRules<'heu' | 'voll' | 'verloren'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly carts: readonly [Cart, Cart];
  readonly bales: Bale[] = [];
  private readonly sticks = new Map<Slot, { x: number; y: number }>();
  private nextId = 0;
  private growAt = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    const cart = (side: Side): Cart => ({
      ...{ side, x: side === 0 ? -4.8 : 4.8, z: 0, vx: 0, vz: 0 },
      ...{ heading: side === 0 ? Math.PI / 2 : -Math.PI / 2, load: 0, trips: 0, safeUntil: 0 },
    });
    this.carts = [cart(0), cart(1)];
    while (this.bales.length < BARROW_RULES.bales) this.grow();
  }

  /** Wer steuert links und rechts, wer vor und zurück? Allein ist es beides dieselbe Person. */
  steering(side: Side): { readonly x: Slot; readonly z: Slot } {
    const hands = this.hands(side);
    const [first = 1, second = first] = hands;
    return this.carts[side].trips % 2 === 0 ? { x: first, z: second } : { x: second, z: first };
  }

  setStick(slot: Slot, x: number, y: number): null {
    this.stir(slot, Math.hypot(x, y) > 0.1);
    this.sticks.set(slot, { x, y });
    return null;
  }

  private grow(): void {
    const R = BARROW_RULES;
    // Heu wächst spiegelbildlich, damit keine Seite näher dran ist.
    for (let tries = 0; tries < 30; tries++) {
      const at = {
        x: (this.rng.next() * 2 - 1) * (R.halfX - 2.9),
        z: (this.rng.next() * 2 - 1) * (R.halfZ - 0.7),
      };
      const clear = [...R.stumps, ...this.bales, ...this.carts].every((p) => distance(p, at) > 1.3);
      if (!clear) continue;
      this.bales.push({ id: this.nextId++, ...at });
      return;
    }
  }

  step(dt: number): BarrowEvent[] {
    if (this.finished) return [];
    const R = BARROW_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BarrowEvent[] = [];
    for (const cart of this.carts) this.drive(cart, dt);
    this.crash(events);
    for (const cart of this.carts) this.visit(cart, events);
    if (this.bales.length < R.bales && now >= this.growAt) {
      this.growAt = now + R.growS;
      this.grow();
    }
    return events;
  }

  private drive(cart: Cart, dt: number): void {
    const R = BARROW_RULES;
    const hands = this.steering(cart.side);
    const speed = this.bySize(cart.side, R.speed) * (1 - R.loadSlow * cart.load);
    const wish = {
      x: (this.sticks.get(hands.x)?.x ?? 0) * speed,
      z: (this.sticks.get(hands.z)?.y ?? 0) * speed,
    };
    const follow = Math.min(1, (R.grip - R.loadGrip * cart.load) * dt);
    cart.vx += (wish.x - cart.vx) * follow;
    cart.vz += (wish.z - cart.vz) * follow;
    cart.x += cart.vx * dt;
    cart.z += cart.vz * dt;
    pushOutOf(cart, R.stumps, R.stumpR + R.cartR);
    cart.x = Math.max(-R.halfX + R.cartR, Math.min(R.halfX - R.cartR, cart.x));
    cart.z = Math.max(-R.halfZ + R.cartR, Math.min(R.halfZ - R.cartR, cart.z));
    if (Math.hypot(cart.vx, cart.vz) > 0.5) cart.heading = Math.atan2(cart.vx, cart.vz);
  }

  private crash(events: BarrowEvent[]): void {
    const R = BARROW_RULES;
    const now = this.clock.time;
    for (const { a, b, fromA, fromB, speed } of bouncePucks(this.carts, R.cartR * 2, 0.6)) {
      events.push({ type: 'bump', at: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } });
      const slower = fromA < fromB ? a : b;
      if (speed < R.crash || slower.load === 0 || now < slower.safeUntil) continue;
      slower.load--;
      slower.safeUntil = now + R.crashRestS;
      for (const slot of this.hands(slower.side)) this.tally.count(slot, 'verloren');
      const x = Math.max(-R.halfX + 2.7, Math.min(R.halfX - 2.7, slower.x));
      this.bales.push({ id: this.nextId++, x, z: slower.z * 0.6 + (slower.z > 0 ? -1.2 : 1.2) });
      events.push({ type: 'drop', cart: slower });
    }
  }

  private visit(cart: Cart, events: BarrowEvent[]): void {
    const R = BARROW_RULES;
    const now = this.clock.time;
    const near = this.bales.findIndex((bale) => distance(bale, cart) < R.cartR + 0.35);
    if (near >= 0 && cart.load < R.hold && now >= cart.safeUntil) {
      this.bales.splice(near, 1);
      this.growAt = Math.max(this.growAt, now + R.growS * 0.5);
      cart.load++;
      events.push({ type: 'load', cart });
    }
    if (cart.load === 0 || distance(cart, R.stables[cart.side]) > R.stableR) return;
    const bales = cart.load;
    this.credit(cart.side, R.worth[(bales - 1) as 0 | 1 | 2 | 3]);
    for (const slot of this.hands(cart.side)) {
      this.tally.count(slot, 'heu', bales);
      if (bales === R.hold) this.tally.count(slot, 'voll');
    }
    cart.load = 0;
    cart.trips++;
    events.push({ type: 'home', cart, bales });
  }

  rival(cart: Cart): Cart {
    return this.carts[otherSide(cart.side)];
  }
}
