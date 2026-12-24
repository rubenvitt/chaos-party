/**
 * Logik von Melonen-Rodeo (rein, MG-027): Reitende rollen träge und tauschen beim Prall Schwung.
 * Wer schneller hineinrollt, macht der anderen Melone einen Riss; beim dritten platzt sie. Zu Fuß
 * läuft man griffig und wird nicht umgestoßen, kann treten und an den Beeten neu aufsteigen.
 */
import {
  MatchRules,
  bouncePucks,
  clampToRadius,
  createShover,
  distance,
  headingOf,
  isMoving,
  isSafe,
  isStunned,
  nearestWithin,
  polar,
  setWalkerStick,
  steeringDeltaV,
  stunWalker,
  type HighlightRule,
  type Point,
  type PuckHit,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RODEO_RULES = {
  radius: 6.4,
  ride: { maxSpeed: 5.4, responsiveness: 1.7, maxAcceleration: 9 },
  footSpeed: 3.4,
  boost: { speed: 5, everyS: 2.2 },
  topSpeed: 9,
  bodyRadius: 0.72,
  bounce: 0.9,
  cracks: 3,
  /** Ab diesem Tempo macht ein Prall Risse; der Rammer muss deutlich schneller sein. */
  ram: { speed: 2.6, lead: 0.8 },
  graceS: 0.9,
  crackPoints: 1,
  burstPoints: 3,
  rideEveryS: 1,
  burstStunS: 0.8,
  kick: { reach: 1.7, speed: 4.5, everyS: 0.9 },
  mountReach: 1.3,
  /** Beete am Rand, an denen neue Melonen wachsen. */
  patches: 3,
  growS: 1.6,
  finaleS: 9,
} as const;

export interface Rider extends Shover {
  /** Risse der eigenen Melone; `null` = zu Fuß. */
  cracks: number | null;
  actReadyAt: number;
  /** Bis dahin zeigt die Ansicht den Tritt bzw. Schub. */
  actUntil: number;
  payAt: number;
}

export interface Patch extends Point {
  readonly id: number;
  /** Ab dann ist die Melone reif. */
  ripeAt: number;
}

export type RodeoEvent =
  | { readonly type: 'finale' }
  | { readonly type: 'boost' | 'kick' | 'mount'; readonly who: Rider }
  | { readonly type: 'bounce'; readonly at: Point }
  | { readonly type: 'crack' | 'burst'; readonly who: Rider; readonly by: Rider };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'platzer',
    min: 2,
    text: (name, n) => `${name} lässt ${n} Melonen platzen.`,
  },
  { kind: 'top', stat: 'tritt', min: 2, text: (name, n) => `${name} tritt ${n}× Melonen ein.` },
  {
    kind: 'top',
    stat: 'matsch',
    min: 2,
    text: (name, n) => `${name} sitzt ${n}× im Melonenmatsch.`,
  },
  { kind: 'last', stat: 'platzer', text: (name) => `${name} macht den letzten Platzer.` },
];

export class RodeoLogic extends MatchRules<'platzer' | 'tritt' | 'matsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly riders: Rider[];
  readonly patches: Patch[];
  /** Risse durch Tritte, die der nächste Schritt meldet. */
  private kicked: RodeoEvent[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, RODEO_RULES.finaleS);
    this.riders = slots.map((slot, index) => {
      const { x, z } = polar(((index + 0.5) / slots.length) * Math.PI * 2, 3.6);
      const body = createShover(slot, x, z, headingOf(-x, -z));
      return { ...body, cracks: 0, actReadyAt: 0, actUntil: 0, payAt: RODEO_RULES.rideEveryS };
    });
    const turn = rng.next() * Math.PI * 2;
    this.patches = Array.from({ length: RODEO_RULES.patches }, (_, id) => {
      const at = polar(turn + (id / RODEO_RULES.patches) * Math.PI * 2, RODEO_RULES.radius - 0.4);
      return { id, ...at, ripeAt: 0 };
    });
  }

  rider(slot: Slot): Rider | undefined {
    return this.riders.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.rider(slot);
    if (who) setWalkerStick(who, x, y);
  }

  /** A: Schub auf der Melone, zu Fuß aufsteigen oder zutreten. */
  act(slot: Slot): RodeoEvent | null {
    const who = this.rider(slot);
    const now = this.clock.time;
    if (!who || isStunned(who, now) || now < who.actReadyAt) return null;
    const { boost, kick, mountReach } = RODEO_RULES;
    if (who.cracks !== null) {
      if (isMoving(who)) who.heading = headingOf(who.stickX, who.stickY);
      who.vx += Math.sin(who.heading) * boost.speed;
      who.vz += Math.cos(who.heading) * boost.speed;
      Object.assign(who, { actReadyAt: now + boost.everyS, actUntil: now + 0.45 });
      return { type: 'boost', who };
    }
    const patch = nearestWithin(this.patches, who, mountReach, (one) => now >= one.ripeAt);
    if (patch) {
      patch.ripeAt = now + RODEO_RULES.growS;
      Object.assign(who, { cracks: 0, vx: 0, vz: 0, actReadyAt: now + 0.5 });
      Object.assign(who, { safeUntil: now + RODEO_RULES.graceS, payAt: now + 1 });
      return { type: 'mount', who };
    }
    Object.assign(who, { actReadyAt: now + kick.everyS, actUntil: now + 0.25 });
    const open = (other: Rider) => other.cracks !== null && !isSafe(other, now);
    const prey = nearestWithin(this.riders, who, kick.reach, open);
    if (prey) {
      const gap = Math.max(0.1, distance(prey, who));
      prey.vx += ((prey.x - who.x) / gap) * kick.speed;
      prey.vz += ((prey.z - who.z) / gap) * kick.speed;
      who.heading = headingOf(prey.x - who.x, prey.z - who.z);
      this.tally.count(slot, 'tritt');
      this.crack(prey, who, now, this.kicked);
    }
    return { type: 'kick', who };
  }

  step(dt: number): RodeoEvent[] {
    if (this.finished) return [];
    const events = this.kicked;
    this.kicked = [];
    if (this.clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = this.clock.time;
    for (const who of this.riders) {
      this.roll(who, now, dt);
      if (who.cracks === null || now < who.payAt) continue;
      who.payAt += RODEO_RULES.rideEveryS;
      this.board.add(who.slot, 1);
    }
    const feet = this.riders.filter((who) => who.cracks === null).map((who) => ({ ...who }));
    for (const hit of bouncePucks(this.riders, RODEO_RULES.bodyRadius * 2, RODEO_RULES.bounce)) {
      this.judge(hit, now, events);
    }
    // Zu Fuß steht man fest: Der Prall ändert nichts am eigenen Platz.
    for (const { slot, x, z } of feet) {
      const who = this.rider(slot);
      if (who?.cracks === null) Object.assign(who, { x, z, vx: 0, vz: 0 });
    }
    return events;
  }

  private roll(who: Rider, now: number, dt: number): void {
    const { ride, footSpeed, topSpeed, radius } = RODEO_RULES;
    const stunned = isStunned(who, now);
    const stick = stunned ? { x: 0, y: 0 } : { x: who.stickX, y: who.stickY };
    if (who.cracks === null) {
      who.vx = stick.x * footSpeed;
      who.vz = stick.y * footSpeed;
    } else {
      const delta = steeringDeltaV({ x: who.vx, z: who.vz }, stick, dt, ride);
      const [vx, vz] = [who.vx + delta.x, who.vz + delta.z];
      const cap = Math.min(1, topSpeed / Math.max(1e-6, Math.hypot(vx, vz)));
      Object.assign(who, { vx: vx * cap, vz: vz * cap });
    }
    if (Math.hypot(who.vx, who.vz) > 0.4) who.heading = headingOf(who.vx, who.vz);
    who.x += who.vx * dt;
    who.z += who.vz * dt;
    const r = Math.hypot(who.x, who.z);
    if (r <= radius) return;
    // Hecke am Rand: federt zurück.
    const [nx, nz] = [who.x / r, who.z / r];
    const out = who.vx * nx + who.vz * nz;
    Object.assign(who, clampToRadius(who.x, who.z, radius));
    if (out <= 0) return;
    who.vx -= nx * out * 1.7;
    who.vz -= nz * out * 1.7;
  }

  private judge(hit: PuckHit<Rider>, now: number, events: RodeoEvent[]): void {
    const { a, b, speed, fromA, fromB } = hit;
    const [by, who, lead] = fromA > fromB ? [a, b, fromA - fromB] : [b, a, fromB - fromA];
    if (speed > 1.5)
      events.push({ type: 'bounce', at: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } });
    const { ram } = RODEO_RULES;
    if (by.cracks === null || who.cracks === null || isSafe(who, now)) return;
    if (speed >= ram.speed && lead >= ram.lead) this.crack(who, by, now, events);
  }

  private crack(who: Rider, by: Rider, now: number, events: RodeoEvent[]): void {
    if (who.cracks === null) return;
    who.cracks++;
    who.safeUntil = now + RODEO_RULES.graceS;
    if (who.cracks < RODEO_RULES.cracks) {
      this.board.add(by.slot, RODEO_RULES.crackPoints);
      events.push({ type: 'crack', who, by });
      return;
    }
    Object.assign(who, { cracks: null, vx: 0, vz: 0, actReadyAt: 0 });
    stunWalker(who, now, RODEO_RULES.burstStunS);
    this.board.add(by.slot, RODEO_RULES.burstPoints);
    this.tally.count(by.slot, 'platzer');
    this.tally.count(who.slot, 'matsch');
    events.push({ type: 'burst', who, by });
  }
}
