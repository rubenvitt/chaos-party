/**
 * Logik von Grillmeister (rein, MG-103): Würstchen bräunen auf einem gemeinsamen Rost, über der
 * wandernden Glut doppelt so schnell. A nimmt das nächste in die Hand, am eigenen Teller zählt es.
 * Unterwegs kann es einem jeder abnehmen.
 */
import {
  createWalker,
  distance,
  isStunned,
  MatchRules,
  nearestWithin,
  polar,
  randomInCircle,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  stunWalker,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GRILL_RULES = {
  radius: 5.4,
  /** Hier liegen Würstchen, außen herum ist Platz für Teller. */
  grate: 3.7,
  plateAt: 4.9,
  plateReach: 1.05,
  sausages: 7,
  spread: 1.5,
  /** Bräune je Sekunde (von, bis) und Faktor über der Glut. */
  cook: [0.075, 0.12],
  hotFactor: 2.1,
  hotRadius: 1.7,
  hotS: 6.5,
  /** So lange raucht ein verkohltes Würstchen, bevor es durch den Rost fällt. */
  smokeS: 1.6,
  regrowS: 0.8,
  speed: 4.2,
  carry: 0.82,
  reach: 1.15,
  stealReach: 1.2,
  waitS: 0.45,
  safeS: 1.3,
  coughS: 1.1,
  finaleS: 12,
} as const;
const R = GRILL_RULES;

/** Stufen der Bräune: ab `from` so viele Punkte. */
export const STUFEN = [
  { from: 0, points: 1, name: 'roh' },
  { from: 0.32, points: 3, name: 'blass' },
  { from: 0.56, points: 6, name: 'braun' },
  { from: 0.78, points: 10, name: 'knusprig' },
] as const;

const FIELD: Bounds = { kind: 'circle', radius: R.radius };
const WALK = { speed: R.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: 0.42, knockback: 0, stunS: 0 };

export const stufeOf = (brown: number) => {
  return STUFEN.reduce<(typeof STUFEN)[number]>(
    (best, s) => (brown >= s.from ? s : best),
    STUFEN[0],
  );
};

export interface Sausage extends Point {
  readonly id: number;
  x: number;
  z: number;
  brown: number;
  pace: number;
  turn: number;
  /** Ab wann es (wieder) auf dem Rost liegt; in der Hand `Infinity`. */
  readyAt: number;
  burntAt: number | null;
}

export interface Cook extends WalkerState {
  readonly slot: Slot;
  readonly plate: Point;
  /** Bräune des Würstchens in der Hand. */
  holds: number | null;
  waitUntil: number;
  /** Nach dem Zugreifen kann ihm eine Weile niemand etwas abnehmen. */
  safeUntil: number;
}

export type GrillEvent =
  | { readonly type: 'grab' | 'burnt'; readonly cook: Cook }
  | { readonly type: 'steal'; readonly cook: Cook; readonly victim: Cook }
  | { readonly type: 'miss'; readonly cook: Cook }
  | { readonly type: 'serve'; readonly cook: Cook; readonly points: number }
  | { readonly type: 'char'; readonly sausage: Sausage }
  | { readonly type: 'hot' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'knusprig',
    min: 2,
    text: (name, n) => `${name} trifft ${n}× genau knusprig.`,
  },
  { kind: 'top', stat: 'klau', min: 2, text: (name, n) => `${name} klaut ${n}× aus der Hand.` },
  { kind: 'top', stat: 'kohle', min: 1, text: (name) => `${name} beißt auf Kohle.` },
];

export class GrillLogic extends MatchRules<'knusprig' | 'klau' | 'kohle'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cooks: Cook[];
  readonly sausages: Sausage[] = [];
  hot: Point = { x: 0, z: 0 };
  private hotUntil = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.cooks = slots.map((slot, index) => {
      const angle = Math.PI * (slots.length === 2 ? index + 1 : (index * 2) / slots.length - 0.5);
      const plate = polar(angle, R.plateAt);
      const start = polar(angle, R.plateAt - 0.6);
      const walker = createWalker(start.x, start.z, Math.atan2(-start.x, -start.z));
      return { slot, plate, ...walker, holds: null, waitUntil: 0, safeUntil: 0 };
    });
    for (let id = 0; id < R.sausages; id++) {
      const { x, z } = this.freeSpot();
      this.sausages.push({ id, x, z, ...this.fresh(0), brown: rng.next() * 0.45 });
    }
  }

  cook(slot: Slot): Cook | undefined {
    return this.cooks.find((cook) => cook.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const cook = this.cook(slot);
    if (cook) setWalkerStick(cook, x, y);
  }

  lies(sausage: Sausage): boolean {
    return this.clock.time >= sausage.readyAt;
  }

  /** Bräune je Sekunde an dieser Stelle. */
  paceOf(sausage: Sausage): number {
    return sausage.pace * (distance(sausage, this.hot) < R.hotRadius ? R.hotFactor : 1);
  }

  /** Wem man gerade etwas abnehmen könnte. */
  victimOf(cook: Cook): Cook | null {
    const now = this.clock.time;
    return nearestWithin(this.cooks, cook, R.stealReach, (other) => {
      return other !== cook && other.holds !== null && now >= other.safeUntil;
    });
  }

  grab(slot: Slot): GrillEvent | null {
    const cook = this.cook(slot);
    const now = this.clock.time;
    if (!cook || this.finished || cook.holds !== null) return null;
    if (now < cook.waitUntil || isStunned(cook, now)) return null;
    cook.waitUntil = now + R.waitS;
    const sausage = nearestWithin(this.sausages, cook, R.reach, (entry) => this.lies(entry));
    const victim = this.victimOf(cook);
    if (sausage) {
      const burnt = sausage.burntAt !== null;
      if (!burnt) Object.assign(cook, { holds: sausage.brown, safeUntil: now + R.safeS * 0.5 });
      else {
        stunWalker(cook, now, R.coughS);
        this.tally.count(slot, 'kohle');
      }
      this.renew(sausage, now);
      return { type: burnt ? 'burnt' : 'grab', cook };
    }
    if (!victim) return { type: 'miss', cook };
    Object.assign(cook, { holds: victim.holds, safeUntil: now + R.safeS });
    Object.assign(victim, { holds: null, waitUntil: now + R.waitS });
    this.tally.count(slot, 'klau');
    return { type: 'steal', cook, victim };
  }

  step(dt: number): GrillEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: GrillEvent[] = [];
    if (now >= this.hotUntil) {
      this.hot = randomInCircle(() => this.rng.next(), R.grate - 1);
      this.hotUntil = now + R.hotS;
      events.push({ type: 'hot' });
    }
    for (const sausage of this.sausages) {
      if (!this.lies(sausage)) continue;
      if (sausage.burntAt !== null) {
        if (now >= sausage.burntAt + R.smokeS) this.renew(sausage, now);
        continue;
      }
      sausage.brown += this.paceOf(sausage) * dt;
      if (sausage.brown < 1) continue;
      sausage.burntAt = now;
      events.push({ type: 'char', sausage });
    }
    for (const cook of this.cooks) {
      stepWalker(cook, cook.holds === null ? dt : dt * R.carry, now, WALK, FIELD);
    }
    resolveBumps(this.cooks, now, BUMP, FIELD);
    for (const cook of this.cooks) {
      if (cook.holds === null || distance(cook, cook.plate) > R.plateReach) continue;
      const { points, name } = stufeOf(cook.holds);
      const gain = points * (this.clock.finale ? 2 : 1);
      if (name === 'knusprig') this.tally.count(cook.slot, 'knusprig');
      cook.holds = null;
      this.board.add(cook.slot, gain);
      events.push({ type: 'serve', cook, points: gain });
    }
    return events;
  }

  private renew(sausage: Sausage, now: number): void {
    // Erst weg vom Rost, damit der eigene alte Platz frei zählt.
    sausage.readyAt = Infinity;
    Object.assign(sausage, this.freeSpot(), this.fresh(now + R.regrowS));
  }

  private fresh(readyAt: number) {
    const [min, max] = R.cook;
    const { rng } = this;
    const pace = min + rng.next() * (max - min);
    return { brown: 0, pace, turn: rng.next() * Math.PI, readyAt, burntAt: null };
  }

  private freeSpot(): Point {
    let best: Point = { x: 0, z: 0 };
    let room = -1;
    for (let n = 0; n < 12; n++) {
      const spot = randomInCircle(() => this.rng.next(), R.grate);
      const others = this.sausages.filter(({ readyAt }) => readyAt !== Infinity);
      const gap = Math.min(9, ...others.map((other) => distance(other, spot)));
      if (gap > room) [best, room] = [spot, gap];
      if (gap >= R.spread) break;
    }
    return best;
  }
}
