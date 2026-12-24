/**
 * Logik von Kegelkugel-Allee (rein, MG-012): Kugeln rollen die Bahn entlang auf die Figuren zu.
 * Kleine lassen sich überspringen (Bonus), große nur umlaufen. Treffer = Herz weg und kurz
 * umgekegelt. Wer steht, sammelt Punkte je Zehntelsekunde.
 */
import {
  MatchRules,
  NO_HOP,
  Spawner,
  createWalker,
  isHopping,
  isStunned,
  loseHeart,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  stunWalker,
  tryHop,
  type Bounds,
  type HeartState,
  type HighlightRule,
  type HopState,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KEGEL_RULES = {
  halfX: 4.2,
  halfZ: 3,
  /** Hier kommen die Kugeln auf die Bahn, hier verschwinden sie. */
  startZ: 13,
  endZ: -6.5,
  speed: 4.4,
  bodyRadius: 0.4,
  hop: { airS: 0.62, restS: 0.3 },
  hopHeight: 1.5,
  hearts: 3,
  graceS: 1.8,
  downS: 0.9,
  small: { radius: 0.5, speed: 8 },
  big: { radius: 1.35, speed: 6.6 },
  bigChance: 0.4,
  /** Jede zweite Kugel zielt auf eine Figur, damit Stillstehen nicht reicht. */
  aimChance: 0.55,
  finaleFactor: 1.25,
  jumpPoints: 10,
  finaleS: 8,
} as const;

const ROLLS = { firstS: 0.2, everyS: 0.72, finaleEveryS: 0.5, warnS: 1.2 } as const;
const LANE: Bounds = { kind: 'rect', halfX: KEGEL_RULES.halfX, halfZ: KEGEL_RULES.halfZ };
const WALK = { speed: KEGEL_RULES.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: KEGEL_RULES.bodyRadius, knockback: 0, stunS: 0 };

export interface Pin extends WalkerState, HeartState, HopState {
  readonly slot: Slot;
}

export interface Ball {
  readonly id: number;
  readonly big: boolean;
  readonly radius: number;
  readonly speed: number;
  readonly bornAt: number;
  x: number;
  z: number;
  /** Wer diese Kugel schon übersprungen hat. */
  readonly jumped: Set<Slot>;
}

export type KegelEvent =
  | { readonly type: 'roll'; readonly ball: Ball }
  | { readonly type: 'gone'; readonly ball: Ball }
  | { readonly type: 'hit'; readonly pin: Pin; readonly ball: Ball }
  | { readonly type: 'jumped'; readonly pin: Pin }
  | { readonly type: 'hop' | 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'sprung', min: 4, text: (name, n) => `${name} hüpft über ${n} Kugeln.` },
  { kind: 'top', stat: 'gekegelt', min: 2, text: (name, n) => `${name} wird ${n}× umgekegelt.` },
  { kind: 'last', stat: 'gekegelt', text: (name) => `${name} fällt als letzter Kegel.` },
];

export class KegelLogic extends MatchRules<'sprung' | 'gekegelt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pins: Pin[];
  readonly balls: Ball[] = [];
  private readonly spawner = new Spawner(ROLLS);
  private nextId = 1;
  private tenths = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, KEGEL_RULES.finaleS);
    this.pins = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 6.4;
      const hearts = KEGEL_RULES.hearts;
      return { slot, ...createWalker(x, index % 2 ? 0.6 : -0.6), ...NO_HOP, hearts, safeUntil: 0 };
    });
  }

  pin(slot: Slot): Pin | undefined {
    return this.pins.find((pin) => pin.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const pin = this.pin(slot);
    if (pin) setWalkerStick(pin, x, y);
  }

  hop(slot: Slot): KegelEvent | null {
    const pin = this.pin(slot);
    const now = this.clock.time;
    if (!pin || pin.hearts <= 0 || isStunned(pin, now)) return null;
    return tryHop(pin, now, KEGEL_RULES.hop) ? { type: 'hop' } : null;
  }

  step(dt: number): KegelEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: KegelEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    for (let n = this.spawner.poll(now, clock.finale, clock.limitS); n > 0; n--) {
      const ball = this.roll(now);
      this.balls.push(ball);
      events.push({ type: 'roll', ball });
    }
    const standing = this.pins.filter((pin) => pin.hearts > 0);
    for (const pin of standing) stepWalker(pin, dt, now, WALK, LANE);
    resolveBumps(standing, now, BUMP, LANE);
    for (const ball of [...this.balls]) {
      ball.z -= ball.speed * dt;
      for (const pin of standing) this.meet(ball, pin, now, events);
      if (ball.z > KEGEL_RULES.endZ) continue;
      this.balls.splice(this.balls.indexOf(ball), 1);
      events.push({ type: 'gone', ball });
    }
    for (const tenths = Math.floor(now * 10 + 1e-6); this.tenths < tenths; this.tenths++) {
      for (const pin of standing) if (!isStunned(pin, now)) this.board.add(pin.slot, 1);
    }
    return events;
  }

  private roll(now: number): Ball {
    const { rng } = this;
    const { big: large, small, bigChance, aimChance, halfX, startZ, finaleFactor } = KEGEL_RULES;
    const big = rng.next() < bigChance;
    const { radius, speed } = big ? large : small;
    const targets = this.pins.filter((pin) => pin.hearts > 0);
    const target = targets[Math.floor(rng.next() * targets.length)];
    const free = (rng.next() * 2 - 1) * (halfX - radius * 0.5);
    const aimed = rng.next() < aimChance && target !== undefined;
    return {
      ...{ id: this.nextId++, big, radius, bornAt: now, jumped: new Set<Slot>() },
      speed: speed * (this.clock.finale ? finaleFactor : 1),
      x: aimed ? target.x : free,
      z: startZ,
    };
  }

  /** Kugel und Kegel berühren sich: übersprungen (nur kleine) oder umgekegelt. */
  private meet(ball: Ball, pin: Pin, now: number, events: KegelEvent[]): void {
    if (pin.hearts <= 0 || !touches(ball, pin)) return;
    if (!ball.big && isHopping(pin, now)) {
      if (ball.jumped.has(pin.slot)) return;
      ball.jumped.add(pin.slot);
      this.board.add(pin.slot, KEGEL_RULES.jumpPoints);
      this.tally.count(pin.slot, 'sprung');
      events.push({ type: 'jumped', pin });
      return;
    }
    if (ball.jumped.has(pin.slot) || !loseHeart(pin, now, KEGEL_RULES.graceS)) return;
    stunWalker(pin, now, KEGEL_RULES.downS);
    pin.hopUntil = now;
    this.tally.count(pin.slot, 'gekegelt');
    events.push({ type: 'hit', pin, ball });
  }
}

/** Berührt die Kugel die Standfläche der Figur (Kugeln sind unten schmaler)? */
export function touches(ball: Ball, pin: { x: number; z: number }): boolean {
  const reach = ball.radius * 0.8 + KEGEL_RULES.bodyRadius * 0.7;
  return Math.hypot(ball.x - pin.x, ball.z - pin.z) < reach;
}
