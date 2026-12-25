/**
 * Logik der Schneefestung (rein, MG-169): Hinter einer Mauer aus fünf Stücken tragen Schneemänner
 * Hüte. Die anderen werfen erst Löcher, dann Hüte herunter. Die Einzelne läuft hinter der Mauer,
 * fängt Bälle in den Löchern und flickt. Schnee dafür liefern nur die Treffer auf die Mauer.
 */
import {
  createWalker,
  isMoving,
  keepApart,
  setWalkerStick,
  SoloRules,
  strollRules,
  stepWalker,
  type Bounds,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SNOW_RULES = {
  halfX: 5.5,
  /** Werfende stehen vorn (Mitte und halbe Tiefe), dahinter Mauer, Laufgang und Schneemänner. */
  frontZ: -4,
  frontHalf: 1.4,
  wallZ: 1,
  laneZ: 2,
  hatZ: 3.9,
  segments: 5,
  bricks: 3,
  startBricks: 1,
  walk: 3.6,
  guard: [2.2, 2.7, 3.1],
  /** Ballflug: nach vorn, dazu quer aus dem Lauf heraus. */
  ball: 9,
  side: 4,
  throwRestS: [0.7, 1.05, 1.25],
  /** Fangen: halbe Breite der Arme. */
  arms: 1.1,
  /** Flicken: Zeit je Ziegel, Schnee am Anfang und höchstens. */
  patchS: 1.1,
  snow: 2,
  maxSnow: 6,
  hatWidth: 0.55,
  hatBackS: 2,
  hat: [3, 3, 3],
  caught: [2, 3, 3],
} as const;

const FRONT: Bounds = {
  kind: 'rect',
  halfX: SNOW_RULES.halfX - 0.3,
  halfZ: SNOW_RULES.frontHalf,
};
const WIDTH = (SNOW_RULES.halfX * 2) / SNOW_RULES.segments;

/** Mitte des Mauerstücks `index`. */
export const segmentX = (index: number): number => -SNOW_RULES.halfX + (index + 0.5) * WIDTH;

/** Mauerstück an der Stelle `x`. */
export const segmentAt = (x: number): number =>
  Math.max(0, Math.min(SNOW_RULES.segments - 1, Math.floor((x + SNOW_RULES.halfX) / WIDTH)));

/** Werfende; `z` zählt von der Mitte der vorderen Zone. */
export interface Thrower extends WalkerState {
  readonly slot: Slot;
  readyAt: number;
}

export interface Segment {
  readonly x: number;
  bricks: number;
  /** Der Hut des Schneemanns dahinter fehlt bis … */
  bareUntil: number;
}

export interface Snowball {
  readonly id: number;
  readonly slot: Slot;
  x: number;
  z: number;
  vx: number;
  past: boolean;
}

export type SnowEvent =
  | { readonly type: 'throw'; readonly who: Thrower }
  | { readonly type: 'wall'; readonly x: number; readonly open: boolean }
  | { readonly type: 'catch'; readonly x: number; readonly points: number }
  | { readonly type: 'hat'; readonly x: number; readonly slot: Slot; readonly points: number }
  | { readonly type: 'patch'; readonly x: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gefangen', min: 3, text: (name, n) => `${name} fängt ${n} Schneebälle.` },
  { kind: 'top', stat: 'huete', min: 3, text: (name, n) => `${name} wirft ${n} Hüte herunter.` },
  { kind: 'top', stat: 'geflickt', min: 5, text: (name, n) => `${name} setzt ${n} Schneeziegel.` },
];

export class SnowLogic extends SoloRules<'gefangen' | 'huete' | 'geflickt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly guard = { x: 0, stickX: 0, patching: false, wants: false, progress: 0, caughtAt: -9 };
  readonly throwers: readonly Thrower[];
  readonly wall: readonly Segment[];
  balls: Snowball[] = [];
  snow: number = SNOW_RULES.snow;
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    this.throwers = this.rest.map((slot, index) => ({
      ...createWalker((index - (this.rest.length - 1) / 2) * 3.4, 0, 0),
      ...{ slot, readyAt: 0.6 },
    }));
    this.wall = Array.from({ length: SNOW_RULES.segments }, (_, index) => ({
      x: segmentX(index),
      bricks: SNOW_RULES.startBricks,
      bareUntil: 0,
    }));
  }

  thrower(slot: Slot): Thrower | undefined {
    return this.throwers.find((who) => who.slot === slot);
  }

  /** Das Mauerstück vor der Einzelnen. */
  get front(): Segment {
    return this.wall[segmentAt(this.guard.x)] ?? { x: 0, bricks: 0, bareUntil: 0 };
  }

  hasHat(segment: Segment): boolean {
    return this.clock.time >= segment.bareUntil;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.thrower(slot);
    if (who) setWalkerStick(who, x, y);
    else if (slot === this.solo) this.guard.stickX = Math.max(-1, Math.min(1, x));
    return null;
  }

  press(slot: Slot): SnowEvent | null {
    if (slot === this.solo) this.guard.wants = true;
    const who = this.thrower(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.readyAt) return null;
    who.readyAt = now + this.perRival(SNOW_RULES.throwRestS);
    const { x } = who;
    const vx = isMoving(who) ? who.stickX * SNOW_RULES.side : 0;
    const z = SNOW_RULES.frontZ + who.z + 0.5;
    this.balls.push({ id: this.serial++, slot, x, z, vx, past: false });
    return { type: 'throw', who };
  }

  release(slot: Slot): null {
    if (slot === this.solo) this.guard.wants = false;
    return null;
  }

  step(dt: number): SnowEvent[] {
    if (this.finished) return [];
    const events: SnowEvent[] = [];
    this.clock.tick(dt);
    for (const who of this.throwers) {
      stepWalker(who, dt, this.clock.time, strollRules(SNOW_RULES.walk), FRONT);
    }
    keepApart(this.throwers, 0.4, FRONT);
    this.stepGuard(dt, events);
    this.balls = this.balls.filter((ball) => this.fly(ball, dt, events));
    return events;
  }

  private stepGuard(dt: number, events: SnowEvent[]): void {
    const { front, guard } = this;
    guard.patching = guard.wants && this.snow > 0 && front.bricks < SNOW_RULES.bricks;
    if (!guard.patching) {
      guard.progress = 0;
      const x = guard.x + guard.stickX * this.perRival(SNOW_RULES.guard) * dt;
      guard.x = Math.max(-SNOW_RULES.halfX + 0.4, Math.min(SNOW_RULES.halfX - 0.4, x));
      return;
    }
    guard.progress += dt / SNOW_RULES.patchS;
    if (guard.progress < 1) return;
    guard.progress = 0;
    this.snow--;
    front.bricks++;
    this.tally.count(this.solo, 'geflickt');
    events.push({ type: 'patch', x: front.x });
  }

  /** Fliegt weiter; `false`, wenn der Ball weg ist. */
  private fly(ball: Snowball, dt: number, events: SnowEvent[]): boolean {
    const R = SNOW_RULES;
    ball.x += ball.vx * dt;
    ball.z += R.ball * dt;
    if (Math.abs(ball.x) > R.halfX) return false;
    const segment = this.wall[segmentAt(ball.x)];
    if (!segment) return false;
    if (!ball.past && ball.z >= R.wallZ) {
      if (segment.bricks > 0) {
        segment.bricks--;
        this.snow = Math.min(R.maxSnow, this.snow + 1);
        events.push({ type: 'wall', x: ball.x, open: segment.bricks === 0 });
        return false;
      }
      ball.past = true;
    }
    if (ball.past && ball.z < R.laneZ + 0.3 && ball.z >= R.laneZ - 0.2) {
      // Wer flickt, bückt sich und fängt nichts.
      const { guard } = this;
      if (!guard.patching && Math.abs(ball.x - guard.x) < R.arms) {
        const points = this.perRival(R.caught);
        guard.caughtAt = this.clock.time;
        this.board.add(this.solo, points);
        this.tally.count(this.solo, 'gefangen');
        events.push({ type: 'catch', x: ball.x, points });
        return false;
      }
    }
    if (ball.z < R.hatZ) return true;
    if (this.hasHat(segment) && Math.abs(ball.x - segment.x) < R.hatWidth) {
      const points = this.perRival(R.hat);
      segment.bareUntil = this.clock.time + R.hatBackS;
      this.board.add(ball.slot, points);
      this.tally.count(ball.slot, 'huete');
      events.push({ type: 'hat', x: segment.x, slot: ball.slot, points });
      return false;
    }
    return ball.z < R.hatZ + 1.4;
  }
}
