/**
 * Logik von Ballon am Seil (rein, MG-186): Jede Person hält ein Seil am selben Heißluftballon. A
 * halten zieht ihn zu sich, dabei rutschen die Hände langsam ab. Über dem Kreis in der Mitte zählt
 * jede Sekunde für alle. Zeichen schweben vor den einzelnen Seilen und gehören der Person davor. Wer
 * einen Ausreißer zur Mitte zurückzieht, bekommt auch etwas. Zu viel Schwung kippt den Korb.
 */
import {
  CoopRules,
  distance,
  polar,
  shuffled,
  type HighlightRule,
  type PerCrew,
  type Point,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const ROPE_RULES = {
  /** Wo die Personen stehen und wie weit der Ballon kommt. */
  radius: 5,
  reach: 3.4,
  ring: 1.15,
  pull: 7.5,
  damping: 1.7,
  /** Zieht den Ballon von selbst sanft zurück. */
  spring: 1.1,
  wind: 2.1,
  windEvery: 3.2,
  /** So lange hält der Griff, so schnell erholt er sich (je s), so lange rutscht er durch. */
  gripS: 1.7,
  rest: 0.75,
  slipS: 1.3,
  /** Ein kurzer Tipp zieht wenigstens so lange. */
  tugS: 0.14,
  /** Ab diesem Tempo kippt der Korb. */
  tipSpeed: 4.3,
  tipS: 1.4,
  tipCost: 2,
  star: 6,
  starAt: 2.05,
  starR: 0.8,
  starS: 3.8,
  starEvery: 2.3,
  /** Rettung: Kehrt der Ballon zurück, belohnt das alle, die wenigstens so lange gezogen haben. */
  rescueS: 0.1,
  rescue: 1,
  /** Punkte, die man beim Durchrutschen verliert. */
  slipCost: 3,
} as const;

/** Richtungen der Seile (Grad) zu zweit, zu dritt, zu viert. */
const ANGLES: PerCrew<readonly number[]> = [
  [180, 0],
  [205, 335, 90],
  [215, 35, 325, 145],
];

export interface Rope extends Point {
  readonly slot: Slot;
  readonly angle: number;
  holding: boolean;
  tugUntil: number;
  /** Griff, 1 = frisch, 0 = rutscht durch. */
  grip: number;
  slipUntil: number;
  rescue: number;
}

export interface Star extends Point {
  readonly id: number;
  readonly slot: Slot;
  readonly until: number;
}

export type RopeEvent =
  | { readonly type: 'star'; readonly star: Star }
  | { readonly type: 'slip' | 'rescue'; readonly rope: Rope }
  | { readonly type: 'tip' | 'second' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'stern', min: 2, text: (name, n) => `${name} schnappt sich ${n} Zeichen.` },
  { kind: 'top', stat: 'rettung', min: 5, text: (name, n) => `${name} rettet den Ballon ${n}×.` },
  {
    kind: 'top',
    stat: 'rutsch',
    min: 2,
    text: (name, n) => `${name} rutscht ${n}× das Seil durch.`,
  },
];

export class RopeLogic extends CoopRules<'stern' | 'rettung' | 'rutsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Ruhe';
  protected readonly goals = [
    [25, 34, 40],
    [17, 27, 34],
    [17, 27, 34],
  ] as const;
  readonly ropes: readonly Rope[];
  readonly balloon = { x: 0, z: 0, vx: 0, vz: 0 };
  readonly stars: Star[] = [];
  wind: Point = { x: 0, z: 0 };
  tipUntil = 0;
  private calm = 0;
  private windAt = 1;
  private starAt = 1.2;
  private queue: Slot[] = [];
  private nextId = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const angles = this.perCrew(ANGLES);
    this.ropes = slots.map((slot, n) => {
      const angle = ((angles[n] ?? 0) * Math.PI) / 180;
      const at = polar(angle, ROPE_RULES.radius);
      return {
        ...{ slot, angle, ...at, holding: false, tugUntil: 0 },
        ...{ grip: 1, slipUntil: 0, rescue: 0 },
      };
    });
  }

  /** Sekunden, die der Ballon ruhig über dem Kreis stand. */
  get shared(): number {
    return Math.max(0, this.calm);
  }

  rope(slot: Slot): Rope | undefined {
    return this.ropes.find((rope) => rope.slot === slot);
  }

  hold(slot: Slot, down: boolean): null {
    const rope = this.rope(slot);
    if (!rope) return null;
    rope.holding = down;
    if (down) rope.tugUntil = this.clock.time + ROPE_RULES.tugS;
    return null;
  }

  pulls(rope: Rope): boolean {
    const now = this.clock.time;
    return now >= rope.slipUntil && (rope.holding || now < rope.tugUntil);
  }

  get centred(): boolean {
    return Math.hypot(this.balloon.x, this.balloon.z) <= ROPE_RULES.ring;
  }

  step(dt: number): RopeEvent[] {
    if (this.finished) return [];
    const R = ROPE_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: RopeEvent[] = [];
    const { balloon } = this;
    let [ax, az] = [this.wind.x, this.wind.z];
    const off = Math.hypot(balloon.x, balloon.z);
    for (const rope of this.ropes) {
      if (!this.pulls(rope)) {
        if (now >= rope.slipUntil) rope.grip = Math.min(1, rope.grip + R.rest * dt);
        continue;
      }
      const dir = polar(rope.angle, 1);
      ax += dir.x * R.pull;
      az += dir.z * R.pull;
      const inward = off > R.ring && dir.x * balloon.x + dir.z * balloon.z < -0.35 * off;
      if (inward) rope.rescue += dt;
      rope.grip -= dt / R.gripS;
      if (rope.grip > 0) continue;
      Object.assign(rope, { grip: 0.5, slipUntil: now + R.slipS });
      this.board.add(rope.slot, -R.slipCost);
      this.tally.count(rope.slot, 'rutsch');
      events.push({ type: 'slip', rope });
    }
    this.drift(ax, az, dt);
    this.catchStars(events);
    if (this.centred) this.thank(events);
    if (now >= this.tipUntil && Math.hypot(balloon.vx, balloon.vz) > R.tipSpeed) {
      this.tipUntil = now + R.tipS;
      this.calm = Math.max(0, this.calm - R.tipCost);
      events.push({ type: 'tip' });
    }
    if (this.centred && now >= this.tipUntil) {
      const before = Math.floor(this.calm);
      this.calm += dt;
      if (Math.floor(this.calm) > before) events.push({ type: 'second' });
    }
    if (now >= this.windAt) {
      this.windAt = now + R.windEvery;
      const angle = this.rng.next() * Math.PI * 2;
      this.wind = polar(angle, R.wind);
      if (this.ropes.length === 2) this.wind = { x: Math.sign(this.wind.x) * R.wind, z: 0 };
    }
    if (now >= this.starAt && this.clock.fitsBeforeEnd(2)) this.hang(now);
    return events;
  }

  /** Der Ballon ist wieder über dem Kreis: Punkte für alle, die ihn hergezogen haben. */
  private thank(events: RopeEvent[]): void {
    for (const rope of this.ropes) {
      const helped = rope.rescue >= ROPE_RULES.rescueS;
      rope.rescue = 0;
      if (!helped) continue;
      this.board.add(rope.slot, ROPE_RULES.rescue);
      this.tally.count(rope.slot, 'rettung');
      events.push({ type: 'rescue', rope });
    }
  }

  private drift(ax: number, az: number, dt: number): void {
    const R = ROPE_RULES;
    const { balloon } = this;
    balloon.vx += (ax - balloon.vx * R.damping - balloon.x * R.spring) * dt;
    balloon.vz += (az - balloon.vz * R.damping - balloon.z * R.spring) * dt;
    balloon.x += balloon.vx * dt;
    balloon.z += balloon.vz * dt;
    const far = Math.hypot(balloon.x, balloon.z);
    if (far <= R.reach) return;
    const share = R.reach / far;
    Object.assign(balloon, { x: balloon.x * share, z: balloon.z * share });
    Object.assign(balloon, { vx: balloon.vx * 0.5, vz: balloon.vz * 0.5 });
  }

  private catchStars(events: RopeEvent[]): void {
    const R = ROPE_RULES;
    const now = this.clock.time;
    for (const star of [...this.stars]) {
      const caught = distance(star, this.balloon) <= R.starR;
      if (!caught && now < star.until) continue;
      this.stars.splice(this.stars.indexOf(star), 1);
      if (!caught) continue;
      this.board.add(star.slot, R.star);
      this.tally.count(star.slot, 'stern');
      events.push({ type: 'star', star });
    }
  }

  private hang(now: number): void {
    const R = ROPE_RULES;
    this.starAt = now + R.starEvery;
    if (this.queue.length === 0) this.queue = shuffled([...this.slots], this.rng);
    const rope = this.rope(this.queue.shift() ?? 1);
    if (!rope || this.stars.some(({ slot }) => slot === rope.slot)) return;
    const at = polar(rope.angle, R.starAt);
    this.stars.push({ id: this.nextId++, slot: rope.slot, ...at, until: now + R.starS });
  }
}
