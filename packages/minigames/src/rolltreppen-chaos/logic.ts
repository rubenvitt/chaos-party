/**
 * Logik von Rolltreppen-Chaos (rein, MG-083): vier Treppenabschnitte mit je drei Rolltreppen. Jeder
 * Abschnitt mischt in Abständen neu, welche hochfahren (immer mindestens eine), und blinkt vorher.
 * Oben geht es über die Rutsche zurück ins Erdgeschoss und von vorn los.
 */
import { gapToLead, RaceRules, type HighlightRule, type Racer } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ROLL_RULES = {
  levels: 4,
  perLevel: 3,
  ascents: 4,
  halfX: 7.4,
  /** Fuß jeder Treppe je Abschnitt (gerade und ungerade) und wie weit sie nach rechts reicht. */
  feet: [
    [-6.6, -1.6, 3.4],
    [-6.8, -1.8, 3.2],
  ],
  run: 2.4,
  walk: 5,
  /** Fahren und Laufen auf der Treppe, in Treppenlängen je s. */
  belt: 0.55,
  stride: 0.5,
  /** So nah am Fuß steigt man auf. */
  reach: 0.55,
  flipS: [3.6, 6.4],
  warnS: 0.9,
  /** Chance, dass mehr als eine Treppe des Abschnitts hochfährt. */
  spare: 0.4,
  slideS: 1.4,
  /** Wer hinten liegt, bekommt etwas Rückenwind (je Stockwerk, höchstens). */
  tailwind: { per: 0.03, max: 0.18 },
} as const;

const R = ROLL_RULES;

export interface Stair {
  readonly id: number;
  readonly level: number;
  /** Unteres Ende; oben ist `foot + run` bzw. auf der ungeraden Etage gespiegelt. */
  readonly foot: number;
  readonly top: number;
  up: boolean;
  /** Dreht gleich um. */
  warned: boolean;
}

export interface Shopper extends Racer {
  /** Stockwerk, auf dem man läuft; auf der Treppe das untere. */
  floor: number;
  x: number;
  stick: { x: number; y: number };
  facing: 1 | -1;
  stair: Stair | null;
  /** Fortschritt auf der Treppe 0–1. */
  along: number;
  ascents: number;
  slideUntil: number;
}

export type RollEvent =
  | { readonly type: 'warn' | 'flip'; readonly level: number }
  | { readonly type: 'board' | 'top' | 'down' | 'roof' | 'floor' | 'finish'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'runter', min: 2, text: (n, c) => `${n} fährt ${c}× wieder nach unten.` },
];

export class RollLogic extends RaceRules<'runter'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.ascents * R.levels;
  readonly shoppers: Shopper[];
  readonly stairs: Stair[] = [];
  private readonly plans: { flipAt: number; ups: boolean[] | null }[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    for (let level = 0; level < R.levels; level++) {
      const mirror = level % 2 === 1;
      const ups = this.mix(null);
      (R.feet[level % 2] ?? []).forEach((left, index) => {
        const [foot, top] = mirror ? [left + R.run, left] : [left, left + R.run];
        const up = ups[index] ?? false;
        this.stairs.push({ id: this.stairs.length, level, foot, top, up, warned: false });
      });
      this.plans.push({ flipAt: this.nextFlip(0), ups: null });
    }
    this.shoppers = slots.map((slot, index) => ({
      ...{ slot, distance: 0, floor: 0, x: (index - (slots.length - 1) / 2) * 2.4 },
      ...{ stick: { x: 0, y: 0 }, facing: 1, stair: null, along: 0, ascents: 0, slideUntil: 0 },
    }));
  }

  shopper(slot: Slot): Shopper | undefined {
    return this.shoppers.find((shopper) => shopper.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const shopper = this.shopper(slot);
    if (shopper) shopper.stick = { x, y };
  }

  sliding(shopper: Shopper): boolean {
    return this.clock.time < shopper.slideUntil;
  }

  step(dt: number): RollEvent[] {
    if (this.finished) return [];
    const events: RollEvent[] = [];
    this.clock.tick(dt);
    for (const [level, plan] of this.plans.entries()) this.stepPlan(plan, level, events);
    for (const shopper of this.shoppers) {
      if (this.sliding(shopper)) continue;
      const lag = gapToLead(shopper, this.shoppers) * R.tailwind.per;
      const part = dt * (1 + Math.min(R.tailwind.max, lag));
      if (shopper.stair) this.ride(shopper, shopper.stair, part, events);
      else this.walk(shopper, part, events);
      shopper.distance = shopper.ascents * R.levels + shopper.floor + shopper.along;
    }
    const winner = this.settle(this.shoppers);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private walk(shopper: Shopper, dt: number, events: RollEvent[]): void {
    const { stick } = shopper;
    if (Math.abs(stick.x) > 0.2) {
      shopper.facing = stick.x > 0 ? 1 : -1;
      shopper.x = Math.max(-R.halfX, Math.min(R.halfX, shopper.x + stick.x * R.walk * dt));
    }
    if (stick.y < 0.45) return;
    const stair = this.stairs.find(
      ({ level, foot }) => level === shopper.floor && Math.abs(foot - shopper.x) <= R.reach,
    );
    if (!stair) return;
    Object.assign(shopper, { stair, along: 0.02 });
    events.push({ type: 'board', slot: shopper.slot });
  }

  private ride(shopper: Shopper, stair: Stair, dt: number, events: RollEvent[]): void {
    const { slot, stick } = shopper;
    const own = Math.abs(stick.y) > 0.2 ? stick.y * R.stride : 0;
    shopper.along += (own + (stair.up ? R.belt : -R.belt)) * dt;
    shopper.facing = stair.top > stair.foot ? 1 : -1;
    const along = Math.max(0, Math.min(1, shopper.along));
    shopper.x = stair.foot + (stair.top - stair.foot) * along;
    if (shopper.along <= 0) {
      Object.assign(shopper, { stair: null, along: 0 });
      this.tally.count(slot, 'runter');
      events.push({ type: 'down', slot });
    } else if (shopper.along >= 1) {
      Object.assign(shopper, { stair: null, along: 0, floor: shopper.floor + 1 });
      events.push({ type: 'top', slot });
      if (shopper.floor < R.levels) return;
      Object.assign(shopper, { floor: 0, ascents: shopper.ascents + 1 });
      // Die Rutsche endet links oder rechts, von beiden Seiten ist es gleich weit.
      shopper.x = this.rng.next() < 0.5 ? -4 : 4;
      shopper.slideUntil = this.clock.time + R.slideS;
      events.push({ type: 'roof', slot });
    }
  }

  private stepPlan(
    plan: { flipAt: number; ups: boolean[] | null },
    level: number,
    events: RollEvent[],
  ): void {
    const now = this.clock.time;
    const stairs = this.stairs.filter((stair) => stair.level === level);
    if (plan.ups === null && now >= plan.flipAt - R.warnS) {
      const ups = this.mix(stairs.map(({ up }) => up));
      plan.ups = ups;
      stairs.forEach((stair, index) => (stair.warned = stair.up !== ups[index]));
      events.push({ type: 'warn', level });
    }
    if (plan.ups === null || now < plan.flipAt) return;
    const { ups } = plan;
    stairs.forEach((stair, index) =>
      Object.assign(stair, { up: ups[index] ?? false, warned: false }),
    );
    events.push({ type: 'flip', level });
    Object.assign(plan, { flipAt: this.nextFlip(now), ups: null });
  }

  /** Neue Richtungen: mindestens eine hoch, mindestens eine runter, nie dieselbe Mischung. */
  private mix(old: readonly boolean[] | null): boolean[] {
    for (;;) {
      const main = this.rng.int(0, R.perLevel - 1);
      const extra = this.rng.next() < R.spare ? this.rng.int(0, R.perLevel - 1) : main;
      const ups = Array.from({ length: R.perLevel }, (_, n) => n === main || n === extra);
      if (!old || ups.some((up, index) => up !== old[index])) return ups;
    }
  }

  private nextFlip(now: number): number {
    return now + R.flipS[0] + this.rng.next() * (R.flipS[1] - R.flipS[0]);
  }
}
