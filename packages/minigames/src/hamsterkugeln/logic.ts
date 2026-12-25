/**
 * Regeln von Hamsterkugeln (rein, MG-139): Körner, goldene Nuss und was ein Zusammenstoß kostet.
 * Wo die Kugeln sind und wie sie abprallen, sagt Havok (`index.ts` trägt Lage und Tempo in `balls`
 * ein und gibt Schub und Stöße an die Körper weiter).
 */
import {
  MatchRules,
  arenaLayout,
  clampStick,
  distance,
  steeringDeltaV,
  type Block,
  type HighlightRule,
  type Point,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const HAMSTER_RULES = {
  arena: 6.2,
  radius: 0.75,
  /** Träge Lenkung: Es dauert, bis eine Kugel rollt, und noch länger, bis sie steht. */
  steering: { maxSpeed: 6, responsiveness: 1.7, maxAcceleration: 6.5 },
  /** Podest in der Mitte mit zwei Rampen (links und rechts). */
  podium: { half: 1.1, height: 0.8, ramp: 1.7 },
  grain: { count: 4, perPlayer: 1, reach: 0.95, backS: 0.8, golden: 5, goldenBackS: 5 },
  /** Ab diesem Aufpralltempo (m/s) fliegen Körner; der Stoß schleudert zusätzlich (m/s). */
  crash: { speed: 2.8, spill: 2, kick: 2.4, lift: 1.6, pauseS: 1, dizzyS: 0.5 },
} as const;

const R = HAMSTER_RULES;
export const CAGE = arenaLayout({ form: 'rund', radius: R.arena });
/** Umriss von Podest samt Rampen (dort liegt kein Korn). */
export const RAMPS: Block = {
  ...{ x: 0, z: 0 },
  halfX: R.podium.half + R.podium.ramp,
  halfZ: R.podium.half,
};

export interface Ball {
  readonly slot: Slot;
  /** Mittelpunkt und Tempo, von der Physik eingetragen. */
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  stick: { x: number; y: number };
  dizzyUntil: number;
  /** Tempo vor dem letzten Schritt: Nach dem Aufprall hat Havok es schon geändert. */
  was: { x: number; z: number };
}

export interface Grain {
  readonly id: number;
  x: number;
  z: number;
  /** Liegt ab dann da (s). */
  from: number;
  /** Herausgefallen: Der Verlierer darf erst nach kurzer Zeit wieder heran. */
  readonly lostBy?: Slot;
}

export type HamsterEvent =
  | { readonly type: 'grain' | 'nut'; readonly slot: Slot; readonly at: Point }
  | {
      readonly type: 'crash';
      /** Der Langsamere, er wird in Richtung `dir` geschleudert. */
      readonly loser: Slot;
      readonly by: Slot;
      readonly at: Point;
      readonly dir: Point;
      readonly spilled: number;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'nuss', min: 2, text: (n, c) => `${n} holt ${c}× die goldene Nuss.` },
  { kind: 'top', stat: 'krach', min: 2, text: (n, c) => `${n} rammt ${c}× Körner heraus.` },
];

export class HamsterLogic extends MatchRules<'nuss' | 'krach'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly balls: Ball[];
  readonly grains: Grain[] = [];
  /** Die Nuss liegt oben auf dem Podest, sobald die Zeit erreicht ist (s). */
  nutFrom = 3;
  private nextId = 0;
  private readonly crashedAt = new Map<string, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.balls = slots.map((slot, index) => {
      const { x, z } = startPlace(index);
      const still = { vx: 0, vz: 0, stick: { x: 0, y: 0 }, dizzyUntil: 0, was: { x: 0, z: 0 } };
      return { slot, x, y: R.radius, z, ...still };
    });
    const count = R.grain.count + slots.length * R.grain.perPlayer;
    for (let n = 0; n < count; n++) this.sow(0);
  }

  ball(slot: Slot): Ball | undefined {
    return this.balls.find((ball) => ball.slot === slot);
  }

  get nut(): boolean {
    return this.clock.time >= this.nutFrom;
  }

  steer(slot: Slot, x: number, y: number): void {
    const ball = this.ball(slot);
    if (ball) ball.stick = clampStick(x, y);
  }

  dizzy(ball: Ball): boolean {
    return this.clock.time < ball.dizzyUntil;
  }

  /** Schub für diesen Schritt als Änderung des Tempos. */
  thrust(ball: Ball, dt: number): Point {
    if (this.dizzy(ball)) return { x: 0, z: 0 };
    return steeringDeltaV({ x: ball.vx, z: ball.vz }, ball.stick, dt, R.steering);
  }

  step(dt: number): HamsterEvent[] {
    if (this.finished) return [];
    const events: HamsterEvent[] = [];
    this.clock.tick(dt);
    this.crashes(events);
    for (const ball of this.balls) {
      this.collect(ball, events);
      ball.was = { x: ball.vx, z: ball.vz };
    }
    return events;
  }

  private collect(ball: Ball, events: HamsterEvent[]): void {
    const now = this.clock.time;
    const high = ball.y > R.radius + R.podium.height * 0.7;
    if (high && this.nut && Math.hypot(ball.x, ball.z) < R.grain.reach) {
      this.nutFrom = now + R.grain.goldenBackS;
      this.board.add(ball.slot, R.grain.golden);
      this.tally.count(ball.slot, 'nuss');
      events.push({ type: 'nut', slot: ball.slot, at: { x: ball.x, z: ball.z } });
    }
    if (ball.y > R.radius + 0.5) return;
    for (const grain of [...this.grains]) {
      const wait = grain.lostBy === ball.slot ? 1.2 : 0;
      if (now < grain.from + wait || distance(ball, grain) > R.grain.reach) continue;
      this.grains.splice(this.grains.indexOf(grain), 1);
      this.board.add(ball.slot, 1);
      if (grain.lostBy === undefined) this.sow(now + R.grain.backS);
      events.push({ type: 'grain', slot: ball.slot, at: { x: grain.x, z: grain.z } });
    }
  }

  private crashes(events: HamsterEvent[]): void {
    const now = this.clock.time;
    this.balls.forEach((a, index) => {
      for (const b of this.balls.slice(index + 1)) {
        const gap = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        const pair = `${a.slot}-${b.slot}`;
        if (gap > R.radius * 2 + 0.1 || now - (this.crashedAt.get(pair) ?? -9) < R.crash.pauseS) {
          continue;
        }
        const dir = { x: (b.x - a.x) / gap, z: (b.z - a.z) / gap };
        const [into, toward] = [along(a.was, dir), -along(b.was, dir)];
        if (into + toward < R.crash.speed) continue;
        this.crashedAt.set(pair, now);
        const aWins = into > toward;
        const [by, loser] = aWins ? [a, b] : [b, a];
        const away = aWins ? dir : { x: -dir.x, z: -dir.z };
        const spilled = Math.min(R.crash.spill, this.board.get(loser.slot));
        this.board.add(loser.slot, -spilled);
        if (spilled > 0) this.tally.count(by.slot, 'krach');
        for (let n = 0; n < spilled; n++) this.spill(loser);
        loser.dizzyUntil = now + R.crash.dizzyS;
        const at = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        events.push({ type: 'crash', loser: loser.slot, by: by.slot, at, dir: away, spilled });
      }
    });
  }

  /** Ein verlorenes Korn kullert ein Stück weg. */
  private spill({ slot, x, z }: Ball): void {
    const angle = this.rng.next() * Math.PI * 2;
    const spot = { x: x + Math.cos(angle) * 1.5, z: z + Math.sin(angle) * 1.5 };
    const { x: gx, z: gz } = inCage(spot);
    this.grains.push({
      id: this.nextId++,
      x: gx,
      z: gz,
      from: this.clock.time + 0.3,
      lostBy: slot,
    });
  }

  /** Neues Korn, nicht unter dem Podest und mit Abstand zu den anderen. */
  private sow(from: number): void {
    let spot: Point = { x: 0, z: 4 };
    for (let tries = 0; tries < 12; tries++) {
      const angle = this.rng.next() * Math.PI * 2;
      const r = 2 + Math.sqrt(this.rng.next()) * (R.arena - R.radius - 2);
      spot = { x: Math.cos(angle) * r, z: Math.sin(angle) * r };
      const free = this.grains.every((other) => distance(other, spot) > 1.6);
      if (free && !onRamps(spot)) break;
    }
    const { x, z } = inCage(spot);
    this.grains.push({ id: this.nextId++, x, z, from });
  }
}

const along = (v: Point, dir: Point): number => v.x * dir.x + v.z * dir.z;

const onRamps = ({ x, z }: Point): boolean =>
  Math.abs(x) < RAMPS.halfX + 0.3 && Math.abs(z) < RAMPS.halfZ + 0.4;

/** Verschiebt eine Stelle so, dass eine Kugel sie erreicht: im Käfig und nicht im Podest. */
function inCage(spot: Point): Point {
  const r = Math.hypot(spot.x, spot.z);
  const max = R.arena - R.radius;
  const fit = r > max ? max / r : 1;
  const [x, z] = [spot.x * fit, spot.z * fit];
  return onRamps({ x, z }) ? { x, z: (z < 0 ? -1 : 1) * (RAMPS.halfZ + 0.5) } : { x, z };
}

/** Startplätze auf den Schrägen: gleich weit von Podest und Rampen. */
export function startPlace(index: number): Point {
  const angle = [0.75, 0.25, 1.25, 1.75][index] ?? 0;
  return { x: Math.cos(angle * Math.PI) * 4.4, z: Math.sin(angle * Math.PI) * 4.4 };
}
