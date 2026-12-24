/**
 * Logik von Schneeball-Fort (rein, MG-062): vier Forts an den Ecken, jede Figur läuft in ihrem.
 * B halten formt einen Ball: Solange steht man still und dreht nur den Wurfpfeil. Große Bälle
 * zählen mehr und brechen durch die Mauer, fliegen aber langsam. Kleine prallen an ihr ab.
 */
import {
  clampToRadius,
  createWalker,
  isMoving,
  MatchRules,
  setWalkerStick,
  type HighlightRule,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FORT_RULES = {
  halfX: 7,
  halfZ: 4.6,
  /** Mitten der Forts; zu zweit stehen sie sich schräg gegenüber. */
  forts: [
    [-4.9, -2.7],
    [4.9, 2.7],
    [-4.9, 2.7],
    [4.9, -2.7],
  ],
  zone: 1.35,
  walk: 3.4,
  /** Formen: volle Größe nach so vielen Sekunden, darunter ist es nur Pulver. */
  formS: 1.5,
  minSize: 0.2,
  /** Flugtempo und Radius von klein bis groß. */
  speed: [12, 5.6],
  radius: [0.22, 0.62],
  body: 0.42,
  /** Mauer: Abstand vor der Mitte, Steine, neuer Stein alle … s. */
  wall: 1.95,
  bricks: 3,
  brickS: 6,
  /** Ab dieser Größe bricht ein Ball durch. */
  heavy: 0.6,
  maxPoints: 4,
  /** Unter dem Schnee: Grundzeit plus Zuschlag nach Größe, danach Schonzeit. */
  buriedS: 0.5,
  buriedPerSize: 0.7,
  safeS: 1.2,
  restS: 0.35,
} as const;

export interface Fort extends WalkerState {
  readonly slot: Slot;
  readonly homeX: number;
  readonly homeZ: number;
  /** Formt seit … (`null` = nicht). */
  formingSince: number | null;
  /** Fertiger Ball in der Hand (0 = keiner). */
  held: number;
  readyAt: number;
  safeUntil: number;
  wall: number;
  nextBrickAt: number;
}

export interface Snowball {
  readonly id: number;
  readonly slot: Slot;
  readonly size: number;
  x: number;
  z: number;
  readonly vx: number;
  readonly vz: number;
  /** Forts, deren Mauer er schon hinter sich hat. */
  readonly past: Set<Slot>;
}

export type FortEvent =
  | { readonly type: 'form' | 'puff' | 'throw'; readonly who: Fort; readonly size: number }
  | { readonly type: 'wall' | 'crash'; readonly who: Fort; readonly ball: Snowball }
  | {
      readonly type: 'hit';
      readonly who: Fort;
      readonly ball: Snowball;
      readonly points: number;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'riesen', min: 2, text: (name, n) => `${name} landet ${n} Riesenbälle.` },
  { kind: 'top', stat: 'begraben', min: 3, text: (name, n) => `${name} wird ${n}× eingeschneit.` },
  { kind: 'top', stat: 'steine', min: 5, text: (name, n) => `${name} zerlegt ${n} Mauersteine.` },
];

const lerp = ([low, high]: readonly [number, number], share: number) => low + (high - low) * share;

export class FortLogic extends MatchRules<'riesen' | 'begraben' | 'steine'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly forts: Fort[];
  balls: Snowball[] = [];
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const { bricks, brickS, forts } = FORT_RULES;
    this.forts = slots.map((slot, index) => {
      const [homeX = 0, homeZ = 0] = forts[index] ?? [];
      return {
        ...createWalker(homeX, homeZ, Math.atan2(-homeX, -homeZ)),
        ...{ slot, homeX, homeZ, formingSince: null, held: 0, readyAt: 0, safeUntil: 0 },
        ...{ wall: bricks, nextBrickAt: brickS },
      };
    });
  }

  fort(slot: Slot): Fort | undefined {
    return this.forts.find((fort) => fort.slot === slot);
  }

  isBuried(fort: Fort): boolean {
    return this.clock.time < fort.stunUntil;
  }

  /** Größe des Balls in der Hand, 0 … 1. */
  size(fort: Fort): number {
    if (fort.formingSince === null) return fort.held;
    return Math.min(1, fort.held + (this.clock.time - fort.formingSince) / FORT_RULES.formS);
  }

  speedFor(size: number): number {
    return lerp(FORT_RULES.speed, size);
  }

  radiusFor(size: number): number {
    return lerp(FORT_RULES.radius, size);
  }

  setStick(slot: Slot, x: number, y: number): null {
    const fort = this.fort(slot);
    if (fort) setWalkerStick(fort, x, y);
    return null;
  }

  form(slot: Slot): FortEvent | null {
    const who = this.fort(slot);
    const now = this.clock.time;
    if (!who || this.finished || this.isBuried(who) || now < who.readyAt) return null;
    if (who.formingSince !== null) return null;
    who.formingSince = now;
    return { type: 'form', who, size: who.held };
  }

  /** B losgelassen: Der Ball bleibt in der Hand, man kann wieder laufen. */
  stopForming(slot: Slot): null {
    const who = this.fort(slot);
    if (who && who.formingSince !== null) {
      who.held = this.size(who);
      who.formingSince = null;
    }
    return null;
  }

  throwBall(slot: Slot): FortEvent | null {
    const who = this.fort(slot);
    const now = this.clock.time;
    if (!who || this.finished || this.isBuried(who) || now < who.readyAt) return null;
    const size = this.size(who);
    if (size <= 0) return null;
    who.held = 0;
    who.formingSince = null;
    who.readyAt = now + FORT_RULES.restS;
    if (size < FORT_RULES.minSize) return { type: 'puff', who, size };
    const speed = this.speedFor(size);
    const vx = Math.sin(who.heading) * speed;
    const vz = Math.cos(who.heading) * speed;
    const past = new Set<Slot>([slot]);
    this.balls.push({ id: this.serial++, slot, size, x: who.x, z: who.z, vx, vz, past });
    return { type: 'throw', who, size };
  }

  step(dt: number): FortEvent[] {
    if (this.finished) return [];
    const events: FortEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const fort of this.forts) this.walk(fort, dt, now);
    this.balls = this.balls.filter((ball) => {
      ball.x += ball.vx * dt;
      ball.z += ball.vz * dt;
      for (const fort of this.forts) {
        if (fort.slot !== ball.slot && this.meets(ball, fort, now, events)) return false;
      }
      return Math.abs(ball.x) < FORT_RULES.halfX + 1.2 && Math.abs(ball.z) < FORT_RULES.halfZ + 1.2;
    });
    return events;
  }

  private walk(fort: Fort, dt: number, now: number): void {
    const R = FORT_RULES;
    if (fort.wall < R.bricks && now >= fort.nextBrickAt) {
      fort.wall++;
      fort.nextBrickAt = now + R.brickS;
    }
    if (this.isBuried(fort) || !isMoving(fort)) return;
    fort.heading = Math.atan2(fort.stickX, fort.stickY);
    if (fort.formingSince !== null) return;
    const dx = fort.x - fort.homeX + fort.stickX * R.walk * dt;
    const dz = fort.z - fort.homeZ + fort.stickY * R.walk * dt;
    const inside = clampToRadius(dx, dz, R.zone);
    fort.x = fort.homeX + inside.x;
    fort.z = fort.homeZ + inside.z;
  }

  /** Mauer und Figur eines Forts; `true` = der Ball ist verbraucht. */
  private meets(ball: Snowball, fort: Fort, now: number, events: FortEvent[]): boolean {
    const R = FORT_RULES;
    const far = Math.hypot(ball.x - fort.homeX, ball.z - fort.homeZ);
    if (far < R.wall && !ball.past.has(fort.slot)) {
      ball.past.add(fort.slot);
      if (fort.wall > 0) {
        if (fort.wall === R.bricks) fort.nextBrickAt = now + R.brickS;
        fort.wall--;
        this.tally.count(ball.slot, 'steine');
        const heavy = ball.size >= R.heavy;
        events.push({ type: heavy ? 'crash' : 'wall', who: fort, ball });
        if (!heavy) return true;
      }
    }
    if (now < fort.safeUntil) return false;
    const reach = this.radiusFor(ball.size) + R.body;
    if (Math.hypot(ball.x - fort.x, ball.z - fort.z) > reach) return false;
    const points = Math.max(1, Math.round(ball.size * R.maxPoints));
    this.board.add(ball.slot, points);
    if (points === R.maxPoints) this.tally.count(ball.slot, 'riesen');
    this.tally.count(fort.slot, 'begraben');
    fort.stunUntil = now + R.buriedS + ball.size * R.buriedPerSize;
    fort.safeUntil = fort.stunUntil + R.safeS;
    fort.held = 0;
    fort.formingSince = null;
    events.push({ type: 'hit', who: fort, ball, points });
    return true;
  }
}
