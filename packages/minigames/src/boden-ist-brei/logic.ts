/**
 * Logik von Der Boden ist Brei (rein, MG-016): Ebbe und Flut wechseln sich ab. In der Ebbe liegen
 * die Kissen der nächsten Flut schon da. In der Flut verbrennt sich, wer nicht auf einem Kissen
 * steht oder gerade darüber springt. Ein überladenes Kissen sinkt schnell und geht unter; mit
 * jeder Flut gibt es weniger Plätze. Bei Ebbe liegen Zuckerwürfel auf dem Boden: Wer sie noch holt,
 * kommt später aufs Kissen.
 */
import {
  MatchRules,
  NO_HOP,
  clampToBounds,
  createWalker,
  isHopping,
  isMoving,
  loseHeart,
  nearestWithin,
  randomInBounds,
  resolveBumps,
  setWalkerStick,
  tryHop,
  type Bounds,
  type HeartState,
  type HighlightRule,
  type HopState,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BREI_RULES = {
  halfX: 6.8,
  halfZ: 4.2,
  speed: 4.3,
  bodyRadius: 0.4,
  ebbS: 2.9,
  /** So lange vor der Flut blubbert der Boden. */
  warnS: 1.4,
  floodS: 3.6,
  small: { radius: 0.95, holds: 1 },
  big: { radius: 1.4, holds: 2 },
  /** Sinken je Sekunde (1 = ganz unten): überladen, sonst langsam. */
  sinkOver: 0.75,
  sinkIdle: 0.1,
  leap: { airS: 0.5, restS: 0.7 },
  leapM: 2.8,
  leapHeight: 1.1,
  hearts: 4,
  graceS: 2.4,
  /** Mit verbrannten Füßen läuft man langsamer. */
  hurtSpeed: 0.75,
  /** Zuckerwürfel je Ebbe (dazu einer je Figur); die Flut löst sie auf. */
  sugar: 2,
  sugarPoints: 12,
  sugarReach: 0.75,
  finaleS: 9,
} as const;

const FLOOR: Bounds = { kind: 'rect', halfX: BREI_RULES.halfX, halfZ: BREI_RULES.halfZ };
const BUMP = { bodyRadius: BREI_RULES.bodyRadius, knockback: 0, stunS: 0 };

export interface Hopper extends WalkerState, HeartState, HopState {
  readonly slot: Slot;
}

export interface Cushion extends Point {
  readonly id: number;
  readonly radius: number;
  readonly holds: number;
  readonly bornAt: number;
  /** 0 = liegt hoch und trocken, 1 = untergegangen. */
  sunk: number;
  load: number;
}

export interface Sugar extends Point {
  readonly id: number;
  readonly bornAt: number;
}

export type BreiEvent =
  | { readonly type: 'cushions' | 'warn' | 'flood' | 'ebb' | 'finale' | 'leap' }
  | { readonly type: 'over'; readonly cushion: Cushion }
  | { readonly type: 'sunk'; readonly cushion: Cushion }
  | { readonly type: 'burn' | 'sugar'; readonly who: Hopper };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'brei', min: 2, text: (name, n) => `${name} steht ${n}× im heißen Brei.` },
  { kind: 'top', stat: 'versenkt', min: 2, text: (name, n) => `${name} versenkt ${n} Kissen.` },
  { kind: 'top', stat: 'zucker', min: 3, text: (name, n) => `${name} nascht ${n} Zuckerwürfel.` },
  { kind: 'last', stat: 'brei', text: (name) => `${name} verbrennt sich zuletzt die Füße.` },
];

export class BreiLogic extends MatchRules<'brei' | 'versenkt' | 'zucker'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly hoppers: Hopper[];
  readonly cushions: Cushion[] = [];
  readonly sugars: Sugar[] = [];
  flooded = false;
  warned = false;
  /** Nächster Wechsel zwischen Ebbe und Flut. */
  turnAt: number = BREI_RULES.ebbS;
  wave = 0;
  private nextId = 1;
  private tenths = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, BREI_RULES.finaleS);
    this.hoppers = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 8;
      const hearts = BREI_RULES.hearts;
      return { slot, ...createWalker(x, index % 2 ? 0.8 : -0.8), ...NO_HOP, hearts, safeUntil: 0 };
    });
    this.lay(0);
  }

  hopper(slot: Slot): Hopper | undefined {
    return this.hoppers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.hopper(slot);
    if (who) setWalkerStick(who, x, y);
  }

  leap(slot: Slot): BreiEvent | null {
    const who = this.hopper(slot);
    if (!who || who.hearts <= 0 || !tryHop(who, this.clock.time, BREI_RULES.leap)) return null;
    if (isMoving(who)) who.heading = Math.atan2(who.stickX, who.stickY);
    return { type: 'leap' };
  }

  /** Kissen unter einem Punkt (untergegangene gibt es nicht mehr). */
  cushionAt(at: Point): Cushion | undefined {
    return this.cushions.find((c) => Math.hypot(c.x - at.x, c.z - at.z) <= c.radius + 0.1);
  }

  /** Steht die Figur auf dem Boden (nicht in der Luft) und trocken? */
  isDry(who: Hopper): boolean {
    return !this.flooded || isHopping(who, this.clock.time) || this.cushionAt(who) !== undefined;
  }

  step(dt: number): BreiEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: BreiEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    this.tide(now, events);
    const alive = this.hoppers.filter((who) => who.hearts > 0);
    for (const who of alive) this.move(who, now, dt);
    resolveBumps(
      alive.filter((who) => !isHopping(who, now)),
      now,
      BUMP,
      FLOOR,
    );
    this.sink(alive, now, dt, events);
    this.nibble(alive, events);
    for (const who of alive) {
      if (this.isDry(who) || !loseHeart(who, now, BREI_RULES.graceS)) continue;
      this.tally.count(who.slot, 'brei');
      events.push({ type: 'burn', who });
    }
    for (const tenths = Math.floor(now * 10 + 1e-6); this.tenths < tenths; this.tenths++) {
      for (const who of alive) {
        if (this.isDry(who)) this.board.add(who.slot, this.flooded ? 3 : 1);
      }
    }
    return events;
  }

  private tide(now: number, events: BreiEvent[]): void {
    if (!this.flooded && !this.warned && now >= this.turnAt - BREI_RULES.warnS) {
      this.warned = true;
      events.push({ type: 'warn' });
    }
    if (now < this.turnAt) return;
    this.flooded = !this.flooded;
    this.turnAt = now + (this.flooded ? BREI_RULES.floodS : BREI_RULES.ebbS);
    if (this.flooded) {
      this.sugars.length = 0;
      events.push({ type: 'flood' });
      return;
    }
    this.warned = false;
    this.wave++;
    this.lay(now);
    events.push({ type: 'ebb' }, { type: 'cushions' });
  }

  /** Legt die Kissen der nächsten Flut aus: erst ein Platz mehr als Figuren, später weniger. */
  private lay(now: number): void {
    const { rng } = this;
    const { small, big, halfX, halfZ } = BREI_RULES;
    const alive = this.hoppers.filter((who) => who.hearts > 0).length;
    let places = Math.max(1, alive + (this.wave < 2 ? 1 : this.wave < 4 ? 0 : -1));
    this.cushions.length = 0;
    while (places > 0) {
      const kind = places >= 3 || (places === 2 && rng.next() < 0.5) ? big : small;
      places -= kind.holds;
      let at = { x: 0, z: 0 };
      for (let tries = 0; tries < 24; tries++) {
        at = {
          x: (rng.next() * 2 - 1) * (halfX - kind.radius),
          z: (rng.next() * 2 - 1) * (halfZ - kind.radius),
        };
        const apart = (c: Cushion) =>
          Math.hypot(c.x - at.x, c.z - at.z) > c.radius + kind.radius + 0.7;
        if (this.cushions.every(apart)) break;
      }
      this.cushions.push({ id: this.nextId++, ...at, ...kind, bornAt: now, sunk: 0, load: 0 });
    }
    for (let left = alive + BREI_RULES.sugar; left > 0; left--) {
      const at = randomInBounds(() => rng.next(), FLOOR, 0.4);
      if (!this.cushionAt(at)) this.sugars.push({ id: this.nextId++, ...at, bornAt: now });
    }
  }

  private move(who: Hopper, now: number, dt: number): void {
    const { speed, leap, leapM, hurtSpeed } = BREI_RULES;
    let [vx, vz] = [who.stickX * speed, who.stickY * speed];
    if (isHopping(who, now)) {
      const pace = leapM / leap.airS;
      [vx, vz] = [Math.sin(who.heading) * pace, Math.cos(who.heading) * pace];
    } else {
      if (isMoving(who)) who.heading = Math.atan2(who.stickX, who.stickY);
      if (now < who.safeUntil) [vx, vz] = [vx * hurtSpeed, vz * hurtSpeed];
    }
    Object.assign(who, clampToBounds(who.x + vx * dt, who.z + vz * dt, FLOOR));
  }

  private nibble(alive: readonly Hopper[], events: BreiEvent[]): void {
    for (const sugar of [...this.sugars]) {
      const who = nearestWithin(alive, sugar, BREI_RULES.sugarReach);
      if (!who) continue;
      this.sugars.splice(this.sugars.indexOf(sugar), 1);
      this.board.add(who.slot, BREI_RULES.sugarPoints);
      this.tally.count(who.slot, 'zucker');
      events.push({ type: 'sugar', who });
    }
  }

  private sink(alive: readonly Hopper[], now: number, dt: number, events: BreiEvent[]): void {
    const grounded = alive.filter((who) => !isHopping(who, now));
    for (const cushion of [...this.cushions]) {
      const before = cushion.load;
      const riders = grounded.filter((who) => this.cushionAt(who) === cushion);
      cushion.load = riders.length;
      if (!this.flooded) continue;
      const over = cushion.load > cushion.holds;
      if (over && before <= cushion.holds) events.push({ type: 'over', cushion });
      if (cushion.load > 0) {
        cushion.sunk += (over ? BREI_RULES.sinkOver : BREI_RULES.sinkIdle) * dt;
      }
      if (cushion.sunk < 1) continue;
      this.cushions.splice(this.cushions.indexOf(cushion), 1);
      for (const who of riders) this.tally.count(who.slot, 'versenkt');
      events.push({ type: 'sunk', cushion });
    }
  }
}
