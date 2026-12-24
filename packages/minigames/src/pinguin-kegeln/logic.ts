/**
 * Logik von Pinguin-Kegeln (rein, MG-025): Kugeln auf glattem Eis. Der Stick beschleunigt nur, die
 * Banden werfen zurück und machen den goldenen Kegel kurz doppelt wert. Kegel und Pinguine
 * tauschen beim Prall ihren Schwung; umgestoßene Kegel stoßen weitere um, alle zählen für den
 * Auslöser.
 */
import {
  MatchRules,
  bouncePucks,
  createShover,
  distance,
  headingOf,
  isSafe,
  isStunned,
  setWalkerStick,
  stunWalker,
  type HighlightRule,
  type Point,
  type Puck,
  type PuckHit,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PINGUIN_RULES = {
  halfX: 7,
  halfZ: 4.4,
  accel: 10,
  maxSpeed: 8.2,
  /** Eis bremst kaum. */
  drag: 0.6,
  radius: 0.5,
  bank: { keep: 0.55, minSpeed: 2.2, doubleS: 1.7 },
  bounce: 0.8,
  /** Ab diesem Tempo stößt ein Rammer um; er muss selbst den größeren Anteil haben. */
  ram: { speed: 3.2, lead: 1.2, points: 2, stunS: 0.9, graceS: 1.1 },
  pin: { speed: 1, points: 1, drag: 1.6, gap: 0.98 },
  /** Der goldene Kegel steht allein und wandert nach jedem Treffer. */
  goldPoints: 5,
  /** Umgestoßene Kegel verschwinden, dann stellt sich anderswo ein neues Dreieck auf. */
  clearS: 0.9,
  rackEveryS: 6.5,
  rackDelayS: 0.8,
  finaleS: 8,
} as const;

export interface Penguin extends Shover {
  /** Bis dahin zählt der goldene Kegel doppelt (Bandenstoß). */
  bankUntil: number;
}

export interface Pin extends Puck {
  readonly id: number;
  /** Wann und durch wen umgestoßen (`null` = steht noch). */
  downAt: number | null;
  by: Slot | null;
  double: boolean;
  readonly gold: boolean;
}

export type KegelEvent =
  | { readonly type: 'finale' | 'rack' | 'strike' }
  | { readonly type: 'bank'; readonly who: Penguin }
  | { readonly type: 'pin'; readonly pin: Pin }
  | { readonly type: 'pin-gone'; readonly pin: Pin }
  | { readonly type: 'ram'; readonly by: Penguin; readonly who: Penguin };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'bande', min: 3, text: (name, n) => `${name} trifft ${n}× über die Bande.` },
  { kind: 'top', stat: 'kegel', min: 5, text: (name, n) => `${name} räumt ${n} Kegel ab.` },
  { kind: 'top', stat: 'ramme', min: 2, text: (name, n) => `${name} rammt ${n} Pinguine um.` },
  {
    kind: 'top',
    stat: 'kreisel',
    min: 3,
    text: (name) => `${name} kreiselt am meisten übers Eis.`,
  },
];

const isPenguin = (puck: Penguin | Pin): puck is Penguin => 'slot' in puck;

export class KegelLogic extends MatchRules<'bande' | 'kegel' | 'ramme' | 'kreisel'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly penguins: Penguin[];
  readonly pins: Pin[] = [];
  private rackAt = 0.4;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, PINGUIN_RULES.finaleS);
    const { halfX, halfZ } = PINGUIN_RULES;
    this.penguins = slots.map((slot, index) => {
      const x = (index % 2 ? 1 : -1) * (halfX - 1.2);
      const z = (index < 2 ? -1 : 1) * (halfZ - 1.2) * (index % 2 ? -1 : 1);
      return { ...createShover(slot, x, z, headingOf(-x, -z)), bankUntil: 0 };
    });
  }

  penguin(slot: Slot): Penguin | undefined {
    return this.penguins.find((who) => who.slot === slot);
  }

  isDouble(who: Penguin): boolean {
    return this.clock.time < who.bankUntil;
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.penguin(slot);
    if (who) setWalkerStick(who, x, y);
  }

  step(dt: number): KegelEvent[] {
    if (this.finished) return [];
    const events: KegelEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = this.clock.time;
    this.setRack(now, events);
    for (const who of this.penguins) this.glide(who, now, dt, events);
    for (const pin of this.pins) this.roll(pin, dt);
    const pucks: (Penguin | Pin)[] = [...this.penguins, ...this.pins];
    for (const hit of bouncePucks(pucks, PINGUIN_RULES.radius * 2, PINGUIN_RULES.bounce)) {
      this.judge(hit, now, events);
    }
    for (const pin of [...this.pins]) {
      if (pin.downAt === null || now < pin.downAt + PINGUIN_RULES.clearS) continue;
      this.pins.splice(this.pins.indexOf(pin), 1);
      events.push({ type: 'pin-gone', pin });
    }
    return events;
  }

  /** Neues Dreieck, wenn alle Kegel liegen oder zu lange nichts geschah; nie auf einem Pinguin. */
  private setRack(now: number, events: KegelEvent[]): void {
    const { halfX, halfZ, pin, rackEveryS } = PINGUIN_RULES;
    if (!this.pins.some((one) => one.gold)) {
      this.setPin(this.freeSpot(halfX - 1, halfZ - 1), true);
      events.push({ type: 'rack' });
    }
    const plain = this.pins.filter((one) => !one.gold);
    const standing = plain.some((one) => one.downAt === null);
    if (now < this.rackAt || (standing && plain.length > 3)) return;
    const at = this.freeSpot(halfX - 2.6, halfZ - 2);
    const side = at.x > 0 ? -1 : 1;
    for (let row = 0; row < 3; row++) {
      for (let n = 0; n <= row; n++) {
        const x = at.x + side * (1 - row) * pin.gap * 0.95;
        const z = at.z + (n - row / 2) * pin.gap * 1.12;
        this.setPin({ x, z }, false);
      }
    }
    this.rackAt = now + rackEveryS;
    events.push({ type: 'rack' });
  }

  private setPin(at: Point, gold: boolean): void {
    const fresh = { vx: 0, vz: 0, downAt: null, by: null, double: false };
    this.pins.push({ id: this.nextId++, ...at, ...fresh, gold });
  }

  /** Möglichst weit weg von allen Pinguinen und Kegeln. */
  private freeSpot(x: number, z: number): Point {
    const spots = Array.from({ length: 6 }, () => ({
      x: (this.rng.next() * 2 - 1) * x,
      z: (this.rng.next() * 2 - 1) * z,
    }));
    const taken: readonly Point[] = [...this.penguins, ...this.pins];
    const room = (at: Point) => Math.min(...taken.map((other) => distance(other, at)));
    return spots.sort((a, b) => room(b) - room(a))[0] ?? { x: 0, z: 0 };
  }

  private glide(who: Penguin, now: number, dt: number, events: KegelEvent[]): void {
    const { accel, maxSpeed, drag, bank, halfX, halfZ, radius } = PINGUIN_RULES;
    if (!isStunned(who, now)) {
      who.vx += who.stickX * accel * dt;
      who.vz += who.stickY * accel * dt;
    }
    const speed = Math.hypot(who.vx, who.vz);
    const keep = Math.exp(-drag * dt) * Math.min(1, maxSpeed / Math.max(speed, 1e-6));
    who.vx *= keep;
    who.vz *= keep;
    who.x += who.vx * dt;
    who.z += who.vz * dt;
    if (speed > 0.6 && !isStunned(who, now)) who.heading = headingOf(who.vx, who.vz);
    const limit = { x: halfX - radius, z: halfZ - radius };
    let struck = 0;
    if (Math.abs(who.x) > limit.x) {
      struck = Math.abs(who.vx);
      who.x = Math.sign(who.x) * limit.x;
      who.vx = -Math.sign(who.x) * struck * bank.keep;
    }
    if (Math.abs(who.z) > limit.z) {
      struck = Math.max(struck, Math.abs(who.vz));
      who.z = Math.sign(who.z) * limit.z;
      who.vz = -Math.sign(who.z) * Math.abs(who.vz) * bank.keep;
    }
    if (struck < bank.minSpeed || isStunned(who, now)) return;
    who.bankUntil = now + bank.doubleS;
    events.push({ type: 'bank', who });
  }

  private roll(pin: Pin, dt: number): void {
    const { halfX, halfZ, radius } = PINGUIN_RULES;
    const keep = Math.exp(-PINGUIN_RULES.pin.drag * dt);
    pin.vx *= Math.abs(pin.x) > halfX - radius && pin.x * pin.vx > 0 ? -keep : keep;
    pin.vz *= Math.abs(pin.z) > halfZ - radius && pin.z * pin.vz > 0 ? -keep : keep;
    pin.x += pin.vx * dt;
    pin.z += pin.vz * dt;
  }

  private judge(hit: PuckHit<Penguin | Pin>, now: number, events: KegelEvent[]): void {
    const { a, b, speed, fromA, fromB } = hit;
    if (isPenguin(a) && isPenguin(b)) {
      if (fromA > fromB) this.ram(a, b, speed, fromA - Math.max(0, fromB), now, events);
      else this.ram(b, a, speed, fromB - Math.max(0, fromA), now, events);
      return;
    }
    if (speed < PINGUIN_RULES.pin.speed) return;
    for (const [pin, other] of [[a, b] as const, [b, a] as const]) {
      if (isPenguin(pin) || pin.downAt !== null) continue;
      const by = isPenguin(other) ? other.slot : other.by;
      if (by === null) continue;
      const double = pin.gold && isPenguin(other) && this.isDouble(other);
      if (double) other.bankUntil = 0;
      Object.assign(pin, { downAt: now, by, double });
      this.score(
        by,
        'kegel',
        pin.gold ? PINGUIN_RULES.goldPoints : PINGUIN_RULES.pin.points,
        double,
      );
      events.push({ type: 'pin', pin });
      if (!pin.gold && this.pins.every((one) => one.gold || one.downAt !== null)) {
        this.rackAt = Math.min(this.rackAt, now + PINGUIN_RULES.rackDelayS);
        events.push({ type: 'strike' });
      }
    }
  }

  private ram(
    by: Penguin,
    who: Penguin,
    speed: number,
    lead: number,
    now: number,
    events: KegelEvent[],
  ): void {
    const { ram } = PINGUIN_RULES;
    if (speed < ram.speed || lead < ram.lead || isSafe(who, now) || isStunned(by, now)) return;
    stunWalker(who, now, ram.stunS);
    who.safeUntil = now + ram.stunS + ram.graceS;
    who.bankUntil = 0;
    this.score(by.slot, 'ramme', ram.points, false);
    this.tally.count(who.slot, 'kreisel');
    events.push({ type: 'ram', by, who });
  }

  private score(slot: Slot, stat: 'kegel' | 'ramme', points: number, double: boolean): void {
    this.board.add(slot, double ? points * 2 : points);
    this.tally.count(slot, stat);
    if (double) this.tally.count(slot, 'bande');
  }
}
