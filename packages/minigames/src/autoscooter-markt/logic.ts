/**
 * Logik von Autoscooter-Markt (rein, MG-134): Wagen mit Schwung auf einer Bahn mit Bande. Ein
 * Stoß ins Heck nimmt dem Getroffenen Birnen ab, je nach Tempo des Auffahrenden, in die Seite nur
 * wenige. Danach ist man
 * kurz geschützt. In zwei angekündigten Phasen verliert der Boden seinen Halt.
 */
import {
  MatchRules,
  arenaLayout,
  bounceBounds,
  bouncePucks,
  clampStick,
  driveVehicle,
  ramSide,
  turnTowards,
  wrapAngle,
  type HighlightRule,
  type Vehicle,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SCOOTER_RULES = {
  halfX: 6.6,
  halfZ: 4.6,
  radius: 0.75,
  drive: { speed: 5.4, pull: 1.8, grip: 5.5, turn: 3.2 },
  ice: { pull: 0.8, grip: 0.45, turn: 3.6 },
  /** Beginn der Eisphasen (s), ihre Dauer und die Warnung davor. */
  iceAt: [9, 23],
  iceS: 7,
  warnS: 1.5,
  wallBounce: 0.55,
  bounce: 0.75,
  bulbs: 20,
  /** Birnen je m/s des Auffahrenden, ab `minHit`; so viele höchstens. */
  perSpeed: 1.1,
  minHit: 1.2,
  maxLoot: 6,
  sideHit: 2.5,
  safeS: 1.3,
  /** Frontal: Wer langsamer war, dreht sich (rad/s, klingt ab) und zeigt sein Heck. */
  spin: { from: 2.2, rate: 7.5, fade: 2.6, free: 1.6 },
  finaleS: 9,
} as const;

const R = SCOOTER_RULES;
export const SCOOTER_ARENA = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });

export interface Scooter extends Vehicle {
  readonly slot: Slot;
  stick: { x: number; y: number };
  /** Dreht sich nach einem Frontalstoß (rad/s). */
  spin: number;
  safeUntil: number;
  /** Letzter Treffer ins Heck (für die Ansicht). */
  hitAt: number;
}

export type ScooterEvent =
  | { readonly type: 'ice'; readonly phase: 'warn' | 'on' | 'off' }
  | { readonly type: 'finale' }
  | { readonly type: 'spin'; readonly slot: Slot }
  | { readonly type: 'bump'; readonly x: number; readonly z: number; readonly speed: number }
  | {
      readonly type: 'loot';
      readonly by: Slot;
      readonly from: Slot;
      readonly bulbs: number;
      readonly x: number;
      readonly z: number;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'treffer', min: 3, text: (n, c) => `${n} fährt ${c}× hinten auf.` },
  { kind: 'top', stat: 'opfer', min: 3, text: (n) => `${n} schaut nie in den Rückspiegel.` },
];

export class ScooterLogic extends MatchRules<'treffer' | 'opfer'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cars: Scooter[];
  /** Boden: griffig, gleich glatt oder glatt. */
  floor: 'griffig' | 'warnung' | 'eis' = 'griffig';

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.cars = slots.map((slot, index) => {
      const angle = Math.PI / 4 + (index * Math.PI * 2) / Math.max(slots.length, 2);
      const [x, z] = [Math.cos(angle) * 4.6, Math.sin(angle) * 3];
      this.board.set(slot, R.bulbs);
      return {
        ...{ slot, x, z, vx: 0, vz: 0, heading: Math.atan2(z, -x) },
        ...{ stick: { x: 0, y: 0 }, spin: 0, safeUntil: 0, hitAt: -9 },
      };
    });
  }

  car(slot: Slot): Scooter | undefined {
    return this.cars.find((car) => car.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const car = this.car(slot);
    if (car) car.stick = clampStick(x, y);
  }

  step(dt: number): ScooterEvent[] {
    if (this.finished) return [];
    const events: ScooterEvent[] = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    this.freeze(events);
    const rules = this.floor === 'eis' ? { ...R.drive, ...R.ice } : R.drive;
    for (const car of this.cars) {
      const push = Math.min(1, Math.hypot(car.stick.x, car.stick.y));
      const spins = Math.abs(car.spin) > R.spin.free;
      if (!spins) turnTowards(car, car.stick, dt, rules.turn);
      car.heading = wrapAngle(car.heading + car.spin * dt);
      car.spin *= Math.exp(-R.spin.fade * dt);
      driveVehicle(car, push < 0.15 || spins ? 0 : push, dt, rules);
      const wall = bounceBounds(car, SCOOTER_ARENA.bounds, R.radius, R.wallBounce);
      if (wall > 2) events.push({ type: 'bump', x: car.x, z: car.z, speed: wall });
    }
    for (const { a, b, fromA, fromB, speed } of bouncePucks(this.cars, R.radius * 2, R.bounce)) {
      const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
      if (speed > 1) events.push({ type: 'bump', x, z, speed });
      if (speed > R.spin.from && ramSide(a, b) === 'vorn' && ramSide(b, a) === 'vorn') {
        const slow = fromA < fromB ? a : b;
        slow.spin = R.spin.rate * (this.rng.next() < 0.5 ? -1 : 1);
        events.push({ type: 'spin', slot: slow.slot });
      }
      this.loot(a, b, fromA, x, z, events);
      this.loot(b, a, fromB, x, z, events);
    }
    return events;
  }

  private freeze(events: ScooterEvent[]): void {
    const now = this.clock.time;
    const near = R.iceAt.find((at) => now >= at - R.warnS && now < at + R.iceS);
    const floor = near === undefined ? 'griffig' : now < near ? 'warnung' : 'eis';
    if (floor === this.floor) return;
    this.floor = floor;
    const phase = floor === 'eis' ? 'on' : floor === 'warnung' ? 'warn' : 'off';
    events.push({ type: 'ice', phase });
  }

  /** `by` fährt mit `speed` auf `from` auf: Nur vorn auf Heck bringt Birnen. */
  private loot(
    by: Scooter,
    from: Scooter,
    speed: number,
    x: number,
    z: number,
    events: ScooterEvent[],
  ): void {
    const now = this.clock.time;
    if (speed < R.minHit || now < from.safeUntil) return;
    const side = ramSide(from, by);
    if (side === 'vorn' || ramSide(by, from) !== 'vorn') return;
    // In die Seite gibt es nur eine Birne, und das auch nur mit Schwung.
    if (side === 'seite' && speed < R.sideHit) return;
    const worth =
      (side === 'seite' ? 1 : Math.round(speed * R.perSpeed)) * (this.clock.finale ? 2 : 1);
    const cap = R.maxLoot * (this.clock.finale ? 2 : 1);
    const bulbs = Math.min(this.board.get(from.slot), cap, worth);
    from.safeUntil = now + R.safeS;
    from.hitAt = now;
    this.board.add(from.slot, -bulbs);
    this.board.add(by.slot, bulbs);
    this.tally.count(by.slot, 'treffer');
    this.tally.count(from.slot, 'opfer');
    events.push({ type: 'loot', by: by.slot, from: from.slot, bulbs, x, z });
  }
}
