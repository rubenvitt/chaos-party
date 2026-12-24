/**
 * Logik des Tablett-Kellners (rein, MG-071): Am Tresen gibt es ein volles Tablett, winkende Tische
 * nehmen, was noch steht. Die Gläser haften nur ein bisschen: Jeder harte Ruck lässt sie auf dem
 * Tablett rutschen, wer mit dem Rand zuerst dran ist, verliert Gläser. Stillstehen rückt sie zurecht.
 */
import {
  clampToBounds,
  createWalker,
  isMoving,
  MatchRules,
  polar,
  setWalkerStick,
  type Bounds,
  type HighlightRule,
  type Point,
  type SlidingWalker,
  steeringDeltaV,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KELLNER_RULES = {
  goal: 60,
  bounds: { kind: 'rect', halfX: 8, halfZ: 4.4 },
  speed: 5.2,
  steer: { maxSpeed: 5.2, responsiveness: 9, maxAcceleration: 22 },
  body: 0.5,
  /** Tresen in der Mitte und Tische ringsum (Radius der Tischplatte). */
  counter: { x: 0, z: 0 },
  counterR: 0.95,
  tables: [
    { x: -6.2, z: 2.6 },
    { x: 0, z: 3.4 },
    { x: 6.2, z: 2.6 },
    { x: -6.2, z: -2.6 },
    { x: 0, z: -3.4 },
    { x: 6.2, z: -2.6 },
  ],
  tableR: 0.75,
  reach: 0.55,
  glasses: 6,
  /** Tablett: Radius 1, Gläser auf dem Ring. */
  ring: 0.42,
  /** Haftung (Ruck, den die Gläser aushalten), Rutschweg je Ruck, Zurechtrücken je s. */
  grip: 10,
  slide: 0.6,
  settle: 0.9,
  /** Neue Gäste winken nach so vielen Sekunden. */
  callS: [0.4, 1.4],
} as const;

const AREA: Bounds = KELLNER_RULES.bounds;
/** Plätze der Gläser: eins in der Mitte, fünf im Kreis. */
export const SEATS: readonly Point[] = [
  { x: 0, z: 0 },
  ...Array.from({ length: KELLNER_RULES.glasses - 1 }, (_, n) =>
    polar((n / (KELLNER_RULES.glasses - 1)) * Math.PI * 2, KELLNER_RULES.ring),
  ),
];

export interface Waiter extends SlidingWalker {
  readonly slot: Slot;
  /** Welche Plätze noch ein Glas haben. */
  glasses: boolean[];
  /** So weit sind die Gläser verrutscht, und wie schnell. */
  tray: { x: number; z: number; vx: number; vz: number };
}

export interface GuestTable extends Point {
  readonly id: number;
  waving: boolean;
}

export type KellnerEvent =
  | { readonly type: 'load' | 'spill'; readonly slot: Slot; readonly count: number }
  | {
      readonly type: 'serve';
      readonly slot: Slot;
      readonly count: number;
      readonly table: GuestTable;
    }
  | { readonly type: 'bump'; readonly slot: Slot; readonly count: number }
  | { readonly type: 'wave'; readonly table: GuestTable };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'voll', min: 1, text: (n, c) => `${n} serviert ${c}× ohne einen Tropfen.` },
  { kind: 'top', stat: 'bruch', min: 4, text: (n, c) => `${n} zerdeppert ${c} Gläser.` },
  { kind: 'top', stat: 'rempler', min: 3, text: (n, c) => `${n} läuft ${c}× in andere hinein.` },
];

export const countGlasses = ({ glasses }: Waiter) => glasses.filter(Boolean).length;

/** Wie viel Platz das äußerste Glas noch bis zum Rand hat (1 = halbes Tablett). */
export function trayRoom({ glasses, tray }: Waiter): number {
  const rooms = SEATS.flatMap((seat, n) =>
    glasses[n] ? 1 - Math.hypot(seat.x + tray.x, seat.z + tray.z) : [],
  );
  return rooms.length > 0 ? Math.min(...rooms) : 1;
}

export class KellnerLogic extends MatchRules<'voll' | 'bruch' | 'rempler'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly waiters: Waiter[];
  readonly tables: GuestTable[];
  private callAt = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.waiters = slots.map((slot, index) => {
      const at = polar(((index + 0.5) / slots.length) * Math.PI * 2, 2.2);
      const tray = { x: 0, z: 0, vx: 0, vz: 0 };
      return {
        ...createWalker(at.x, at.z),
        vx: 0,
        vz: 0,
        slot,
        glasses: SEATS.map(() => true),
        tray,
      };
    });
    this.tables = KELLNER_RULES.tables.map((at, id) => ({ ...at, id, waving: false }));
    for (let n = 0; n < this.wanted; n++) this.beckon();
  }

  /** So viele Tische sollen zugleich winken. */
  private get wanted(): number {
    return Math.max(2, this.slots.length);
  }

  override get finished(): boolean {
    return super.finished || this.slots.some((slot) => this.board.get(slot) >= KELLNER_RULES.goal);
  }

  waiter(slot: Slot): Waiter | undefined {
    return this.waiters.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.waiter(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  step(dt: number): KellnerEvent[] {
    if (this.finished) return [];
    const events: KellnerEvent[] = [];
    this.clock.tick(dt);
    const before = this.waiters.map(({ vx, vz }) => ({ vx, vz }));
    for (const who of this.waiters) this.walk(who, dt);
    this.collide(events);
    for (const [index, who] of this.waiters.entries()) {
      const old = before[index] ?? who;
      const lost = this.slip(who, who.vx - old.vx, who.vz - old.vz, dt);
      if (lost > 0) {
        this.tally.count(who.slot, 'bruch', lost);
        events.push({ type: 'spill', slot: who.slot, count: lost });
      }
      this.serve(who, events);
    }
    this.call(events);
    return events;
  }

  private walk(who: Waiter, dt: number): void {
    const R = KELLNER_RULES;
    const stick = { x: who.stickX, y: who.stickY };
    const delta = steeringDeltaV({ x: who.vx, z: who.vz }, stick, dt, R.steer);
    who.vx += delta.x;
    who.vz += delta.z;
    if (isMoving(who)) who.heading = Math.atan2(who.stickX, who.stickY);
    const [x, z] = [who.x + who.vx * dt, who.z + who.vz * dt];
    const at = clampToBounds(x, z, AREA);
    if (at.x !== x) who.vx = 0;
    if (at.z !== z) who.vz = 0;
    [who.x, who.z] = [at.x, at.z];
    this.block(who, R.counter, R.counterR);
    for (const table of this.tables) this.block(who, table, R.tableR);
  }

  /** Runde Möbel: herausschieben, der Stoß bleibt im Tablett. */
  private block(who: Waiter, at: Point, radius: number): void {
    const reach = radius + KELLNER_RULES.body;
    const [dx, dz] = [who.x - at.x, who.z - at.z];
    const gap = Math.hypot(dx, dz);
    if (gap >= reach || gap < 1e-6) return;
    const [nx, nz] = [dx / gap, dz / gap];
    who.x = at.x + nx * reach;
    who.z = at.z + nz * reach;
    const into = who.vx * nx + who.vz * nz;
    if (into >= 0) return;
    who.vx -= into * nx;
    who.vz -= into * nz;
  }

  /** Zwei Kellner stoßen zusammen: Beide bekommen denselben Ruck. */
  private collide(events: KellnerEvent[]): void {
    const reach = KELLNER_RULES.body * 2;
    for (const [i, a] of this.waiters.entries()) {
      for (const b of this.waiters.slice(i + 1)) {
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const gap = Math.hypot(dx, dz) || 1e-6;
        if (gap >= reach) continue;
        const [nx, nz] = [dx / gap, dz / gap];
        const push = (reach - gap) / 2;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
        const [intoA, intoB] = [a.vx * nx + a.vz * nz, -(b.vx * nx + b.vz * nz)];
        const hit = intoA + intoB;
        if (hit <= 0) continue;
        a.vx -= nx * hit * 0.7;
        a.vz -= nz * hit * 0.7;
        b.vx += nx * hit * 0.7;
        b.vz += nz * hit * 0.7;
        if (hit < 2) continue;
        const { slot } = intoA >= intoB ? a : b;
        this.tally.count(slot, 'rempler');
        events.push({ type: 'bump', slot, count: 0 });
      }
    }
  }

  /** Gläser rutschen gegen den Ruck; liefert, wie viele vom Rand fallen. */
  private slip(who: Waiter, dvx: number, dvz: number, dt: number): number {
    const R = KELLNER_RULES;
    const { tray } = who;
    const jolt = Math.hypot(dvx, dvz) / dt;
    const slipping = Math.hypot(tray.vx, tray.vz);
    if (jolt > R.grip || slipping > 0) {
      tray.vx -= dvx * R.slide;
      tray.vz -= dvz * R.slide;
      // Reibung bremst, dreht aber nie um.
      const speed = Math.hypot(tray.vx, tray.vz);
      const left = speed > 0 ? Math.max(0, 1 - (R.grip * R.slide * dt) / speed) : 0;
      tray.vx *= left;
      tray.vz *= left;
      tray.x += tray.vx * dt;
      tray.z += tray.vz * dt;
    }
    if (Math.hypot(who.vx, who.vz) < 0.4) {
      const calm = Math.max(0, 1 - (R.settle * dt) / Math.max(1e-6, Math.hypot(tray.x, tray.z)));
      tray.x *= calm;
      tray.z *= calm;
    }
    let lost = 0;
    for (const [n, seat] of SEATS.entries()) {
      if (!who.glasses[n] || Math.hypot(seat.x + tray.x, seat.z + tray.z) <= 1) continue;
      who.glasses[n] = false;
      lost++;
    }
    return lost;
  }

  private serve(who: Waiter, events: KellnerEvent[]): void {
    const R = KELLNER_RULES;
    const near = (at: Point, radius: number) =>
      Math.hypot(who.x - at.x, who.z - at.z) < radius + R.body + R.reach;
    const count = countGlasses(who);
    if (count === 0) {
      if (!near(R.counter, R.counterR)) return;
      who.glasses = SEATS.map(() => true);
      who.tray = { x: 0, z: 0, vx: 0, vz: 0 };
      events.push({ type: 'load', slot: who.slot, count: R.glasses });
      return;
    }
    const table = this.tables.find((at) => at.waving && near(at, R.tableR));
    if (!table) return;
    table.waving = false;
    who.glasses = SEATS.map(() => false);
    this.board.add(who.slot, count);
    if (count === R.glasses) this.tally.count(who.slot, 'voll');
    this.callAt ||= this.clock.time + this.pause();
    events.push({ type: 'serve', slot: who.slot, count, table });
  }

  private call(events: KellnerEvent[]): void {
    const now = this.clock.time;
    if (this.callAt === 0 || now < this.callAt) return;
    const table = this.beckon();
    if (table) events.push({ type: 'wave', table });
    const missing = this.wanted - this.tables.filter(({ waving }) => waving).length;
    this.callAt = missing > 0 ? now + this.pause() : 0;
  }

  /** Ein weiterer Tisch winkt. */
  private beckon(): GuestTable | null {
    const free = this.tables.filter(({ waving }) => !waving);
    if (free.length === 0) return null;
    const table = this.rng.pick(free);
    table.waving = true;
    return table;
  }

  private pause(): number {
    const [from, to] = KELLNER_RULES.callS;
    return from + this.rng.next() * (to - from);
  }
}
