/**
 * Logik vom Kegelriesen (rein, MG-164): Eine Person rollt Kugeln und lenkt sie noch im Rollen, die
 * anderen sind Kegel, sammeln Kronen und weichen aus. Wer umfällt, reißt mit, wer hinter ihm
 * steht. Nach ein paar Sekunden stehen alle wieder auf.
 */
import {
  clampToRect,
  createWalker,
  distance,
  isHopping,
  isMoving,
  NO_HOP,
  resolveBumps,
  setWalkerStick,
  SoloRules,
  tryHop,
  type Bounds,
  type HighlightRule,
  type HopState,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PIN_RULES = {
  /** Bahn: halbe Breite, Abwurf vorn, Kegelfeld hinten. */
  halfX: 3.4,
  giantZ: -6.4,
  pitMin: 0.6,
  pitMax: 5.4,
  exitZ: 7,
  giant: 3.6,
  pin: 2.7,
  /** Schwung holen: volle Kraft nach … s; Tempo von schwach bis stark. */
  windS: 0.8,
  speed: [8.5, 13],
  /** Lenken im Rollen (Beschleunigung quer). */
  spin: 13,
  ballR: 0.55,
  pinR: 0.34,
  restS: [0.9, 0.75, 0.75],
  downS: 3,
  safeS: 1.1,
  /** Umfallen reißt mit, wer so nah in Rollrichtung steht. */
  topple: 1.7,
  toppleHalf: 0.75,
  points: [4, 3, 2],
  strike: 2,
  /** Kronen auf dem Feld und Pause bis zur nächsten, gegen einen, zwei, drei Kegel. */
  crowns: [1, 2, 2],
  crownBackS: [1.4, 2.5, 2.7],
  grab: 0.7,
  hop: { airS: 0.55, restS: 3.2 },
} as const;

const PIT: Bounds = { kind: 'rect', halfX: PIN_RULES.halfX - 0.4, halfZ: 99 };

export interface Pin extends WalkerState, HopState {
  readonly slot: Slot;
  downUntil: number;
  safeUntil: number;
  /** Richtung, in die er fiel. */
  fallX: number;
  fallZ: number;
}

export interface Ball {
  readonly id: number;
  x: number;
  z: number;
  vx: number;
  readonly vz: number;
  readonly hit: Set<Slot>;
}

export interface Crown extends Point {
  readonly id: number;
  readyAt: number;
}

export type PinEvent =
  | { readonly type: 'wind' | 'roll'; readonly power: number }
  | { readonly type: 'hop' | 'up'; readonly who: Pin }
  | { readonly type: 'crown'; readonly who: Pin; readonly at: Point }
  | { readonly type: 'fell'; readonly who: Pin; readonly chain: boolean }
  | { readonly type: 'strike' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'alle', min: 1, text: (name, n) => `${name} räumt ${n}× komplett ab.` },
  { kind: 'top', stat: 'kronen', min: 5, text: (name, n) => `${name} sammelt ${n} Kronen.` },
  { kind: 'top', stat: 'gefallen', min: 4, text: (name, n) => `${name} fällt ${n}× um.` },
];

export class PinLogic extends SoloRules<'alle' | 'kronen' | 'gefallen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly giant = { x: 0, stickX: 0 };
  readonly pins: readonly Pin[];
  readonly crowns: Crown[];
  ball: Ball | null = null;
  /** Holt Schwung seit … */
  windingSince: number | null = null;
  readyAt = 0.6;
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    this.pins = this.rest.map((slot, index) => ({
      ...createWalker((index - (this.rest.length - 1) / 2) * 1.9, 2.4 + (index % 2) * 1.4, Math.PI),
      ...NO_HOP,
      ...{ slot, downUntil: 0, safeUntil: 0, fallX: 0, fallZ: 1 },
    }));
    this.crowns = Array.from({ length: this.perRival(PIN_RULES.crowns) }, (_, id) => {
      return { id, readyAt: 0.8, ...this.spot() };
    });
  }

  private spot(): Point {
    const { halfX, pitMax, pitMin } = PIN_RULES;
    return {
      x: (this.rng.next() * 2 - 1) * (halfX - 0.8),
      z: pitMin + 0.4 + this.rng.next() * (pitMax - pitMin - 0.8),
    };
  }

  pin(slot: Slot): Pin | undefined {
    return this.pins.find((entry) => entry.slot === slot);
  }

  isDown(pin: Pin): boolean {
    return this.clock.time < pin.downUntil;
  }

  get power(): number {
    if (this.windingSince === null) return 0;
    return Math.min(1, (this.clock.time - this.windingSince) / PIN_RULES.windS);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const pin = this.pin(slot);
    if (pin) setWalkerStick(pin, x, y);
    else if (slot === this.solo) this.giant.stickX = Math.max(-1, Math.min(1, x));
    return null;
  }

  press(slot: Slot): PinEvent | null {
    if (this.finished) return null;
    const now = this.clock.time;
    const pin = this.pin(slot);
    if (pin) {
      return !this.isDown(pin) && tryHop(pin, now, PIN_RULES.hop)
        ? { type: 'hop', who: pin }
        : null;
    }
    if (slot !== this.solo || this.ball || now < this.readyAt || this.windingSince !== null)
      return null;
    this.windingSince = now;
    return { type: 'wind', power: 0 };
  }

  release(slot: Slot): PinEvent | null {
    if (slot !== this.solo || this.windingSince === null || this.finished) return null;
    const { power } = this;
    const [slow, fast] = PIN_RULES.speed;
    this.windingSince = null;
    this.ball = {
      id: this.serial++,
      x: this.giant.x,
      z: PIN_RULES.giantZ + 0.9,
      vx: 0,
      vz: slow + (fast - slow) * power,
      hit: new Set(),
    };
    return { type: 'roll', power };
  }

  step(dt: number): PinEvent[] {
    if (this.finished) return [];
    const events: PinEvent[] = [];
    const before = this.clock.time;
    this.clock.tick(dt);
    const now = this.clock.time;
    const { halfX, pitMax, pitMin } = PIN_RULES;
    if (!this.ball) {
      const speed = PIN_RULES.giant * (this.windingSince === null ? 1 : 0.45);
      const x = this.giant.x + this.giant.stickX * speed * dt;
      this.giant.x = Math.max(-halfX + 0.6, Math.min(halfX - 0.6, x));
    }
    for (const pin of this.pins) {
      if (pin.downUntil > before && pin.downUntil <= now) events.push({ type: 'up', who: pin });
      if (this.isDown(pin) || !isMoving(pin)) continue;
      pin.heading = Math.atan2(pin.stickX, pin.stickY);
      pin.x += pin.stickX * PIN_RULES.pin * dt;
      pin.z += pin.stickY * PIN_RULES.pin * dt;
    }
    const standing = this.pins.filter((pin) => !this.isDown(pin));
    resolveBumps(standing, 0, { bodyRadius: 0.38, knockback: 0, stunS: 0 }, PIT);
    const middle = (pitMin + pitMax) / 2;
    for (const pin of standing) {
      const at = clampToRect(pin.x, pin.z - middle, halfX - 0.4, (pitMax - pitMin) / 2);
      pin.x = at.x;
      pin.z = at.z + middle;
      this.collect(pin, now, events);
    }
    if (this.ball) this.roll(this.ball, dt, now, events);
    return events;
  }

  private collect(pin: Pin, now: number, events: PinEvent[]): void {
    for (const crown of this.crowns) {
      if (now < crown.readyAt || distance(crown, pin) > PIN_RULES.grab) continue;
      const at = { x: crown.x, z: crown.z };
      this.board.add(pin.slot, 1);
      this.tally.count(pin.slot, 'kronen');
      Object.assign(crown, this.spot(), { readyAt: now + this.perRival(PIN_RULES.crownBackS) });
      events.push({ type: 'crown', who: pin, at });
    }
  }

  private roll(ball: Ball, dt: number, now: number, events: PinEvent[]): void {
    const R = PIN_RULES;
    ball.vx += this.giant.stickX * R.spin * dt;
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;
    const edge = R.halfX - R.ballR + 0.2;
    if (Math.abs(ball.x) > edge) {
      // Die Bande schluckt den Drall.
      ball.x = Math.sign(ball.x) * edge;
      ball.vx *= -0.3;
    }
    const standing = this.pins.filter((pin) => !this.isDown(pin)).length;
    const before = ball.hit.size;
    for (const pin of this.pins) {
      if (this.isDown(pin) || now < pin.safeUntil || isHopping(pin, now)) continue;
      if (distance(ball, pin) < R.ballR + R.pinR) this.fell(pin, ball, false, now, events);
    }
    if (ball.hit.size > before && ball.hit.size >= this.pins.length && standing > 0) {
      if (this.pins.length > 1) {
        this.board.add(this.solo, R.strike);
        this.tally.count(this.solo, 'alle');
        events.push({ type: 'strike' });
      }
    }
    if (ball.z > R.exitZ) {
      this.ball = null;
      this.readyAt = now + this.perRival(R.restS);
    }
  }

  private fell(pin: Pin, ball: Ball, chain: boolean, now: number, events: PinEvent[]): void {
    const R = PIN_RULES;
    const [dx, dz] = [pin.x - ball.x, pin.z - ball.z + 0.6];
    const length = Math.hypot(dx, dz) || 1;
    pin.fallX = dx / length;
    pin.fallZ = dz / length;
    pin.downUntil = now + R.downS;
    pin.safeUntil = pin.downUntil + R.safeS;
    ball.hit.add(pin.slot);
    this.board.add(this.solo, this.perRival(R.points));
    this.tally.count(pin.slot, 'gefallen');
    events.push({ type: 'fell', who: pin, chain });
    for (const next of this.pins) {
      if (this.isDown(next) || now < next.safeUntil) continue;
      const [ex, ez] = [next.x - pin.x, next.z - pin.z];
      const far = Math.hypot(ex, ez);
      const along = (ex * pin.fallX + ez * pin.fallZ) / (far || 1);
      if (far < R.topple && along > Math.cos(R.toppleHalf))
        this.fell(next, { ...ball, x: pin.x, z: pin.z }, true, now, events);
    }
  }
}
