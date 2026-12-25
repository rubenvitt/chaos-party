/**
 * Logik der Vogelscheuche (rein, MG-162): Krähen picken Mais, die Vogelscheuche verscheucht sie.
 * Sie kann sich nur rühren, solange keine Krähe sie ansieht. Wer pickt, hat den Kopf unten und
 * sieht nichts. Ihr „Buh“ wirkt auch aus der Starre, braucht dann aber lange Luft.
 */
import {
  clampToBounds,
  createWalker,
  distance,
  isMoving,
  resolveBumps,
  setWalkerStick,
  SoloRules,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SCARE_RULES = {
  halfX: 6.6,
  halfZ: 4,
  /** Maispflanzen: Plätze, Körner je Pflanze, ein Korn wächst nach … s nach. */
  corn: [
    { x: -4.6, z: 2.4 },
    { x: -1.6, z: 3 },
    { x: 1.8, z: 2.2 },
    { x: 4.9, z: 2.8 },
    { x: -4.9, z: -1.6 },
    { x: -1.7, z: -2.8 },
    { x: 1.6, z: -1.9 },
    { x: 4.7, z: -2.6 },
  ],
  grains: 5,
  growS: 2.6,
  peckS: 0.9,
  reach: 0.95,
  crow: 3.1,
  /** Tempo der Vogelscheuche gegen eine, zwei und drei Krähen. */
  scarecrow: [2.2, 3.7, 4.2],
  /** Blickfeld einer Krähe (halber Winkel) und Weite. */
  view: 0.75,
  sight: 11,
  /** Wer so lange nur herumsteht, nickt ein und sieht nichts, bis er sich rührt. */
  dozeS: 2.5,
  touch: 0.95,
  /** „Buh“: Reichweite und Pause gegen eine, zwei, drei Krähen. */
  boo: 2,
  booRestS: [7.5, 5.2, 4.4],
  /** Verscheucht: so lange in der Luft, danach Schonzeit. */
  flyS: 2.4,
  safeS: 1.6,
  scared: [3, 3, 3],
} as const;

const FIELD: Bounds = { kind: 'rect', halfX: SCARE_RULES.halfX, halfZ: SCARE_RULES.halfZ };

export interface Bird extends WalkerState {
  readonly slot: Slot;
  /** Hält A gedrückt (will picken). */
  wants: boolean;
  /** Fortschritt am laufenden Korn, s. */
  peck: number;
  pecking: boolean;
  /** Steht seit … s herum, ohne zu picken. */
  idle: number;
  awayUntil: number;
  safeUntil: number;
}

export interface Corn extends Point {
  readonly id: number;
  grains: number;
  growAt: number;
}

export type ScareEvent =
  | { readonly type: 'grain'; readonly who: Bird; readonly corn: Corn }
  | { readonly type: 'scared'; readonly who: Bird; readonly points: number }
  | { readonly type: 'boo'; readonly at: Point; readonly count: number }
  | { readonly type: 'back'; readonly who: Bird };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'erschreckt',
    min: 3,
    text: (name, n) => `${name} verscheucht ${n} Krähen.`,
  },
  { kind: 'top', stat: 'koerner', min: 8, text: (name, n) => `${name} pickt ${n} Körner weg.` },
  { kind: 'top', stat: 'geflohen', min: 4, text: (name, n) => `${name} erschrickt ${n}×.` },
];

export class ScareLogic extends SoloRules<'erschreckt' | 'koerner' | 'geflohen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly scarecrow: WalkerState & { readonly slot: Slot };
  readonly birds: readonly Bird[];
  readonly corn: readonly Corn[];
  /** Eine Krähe sieht die Vogelscheuche gerade an. */
  watched = false;
  booReadyAt = 1.5;
  booAt = -9;
  /** Ereignisse aus Eingaben; der nächste Schritt gibt sie weiter. */
  private readonly pending: ScareEvent[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    this.scarecrow = { ...createWalker(0, 0.2, Math.PI), slot: this.solo };
    this.birds = this.rest.map((slot, index) => ({
      ...createWalker((index - (this.rest.length - 1) / 2) * 3.4, -3.7, 0),
      ...{ slot, wants: false, peck: 0, pecking: false, idle: 0, awayUntil: 0, safeUntil: 1.5 },
    }));
    this.corn = SCARE_RULES.corn.map((at, id) => ({ ...at, id, grains: 3, growAt: 0 }));
  }

  bird(slot: Slot): Bird | undefined {
    return this.birds.find((bird) => bird.slot === slot);
  }

  isAway(bird: Bird): boolean {
    return this.clock.time < bird.awayUntil;
  }

  dozes(bird: Bird): boolean {
    return bird.idle > SCARE_RULES.dozeS;
  }

  sees(bird: Bird, at: Point = this.scarecrow): boolean {
    if (bird.pecking || this.dozes(bird) || this.isAway(bird)) return false;
    const [dx, dz] = [at.x - bird.x, at.z - bird.z];
    if (Math.hypot(dx, dz) > SCARE_RULES.sight) return false;
    const off = Math.atan2(dx, dz) - bird.heading;
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < SCARE_RULES.view;
  }

  cornAt(at: Point): Corn | null {
    return this.corn.find((corn) => distance(corn, at) < SCARE_RULES.reach) ?? null;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = slot === this.solo ? this.scarecrow : this.bird(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): null {
    const bird = this.bird(slot);
    if (bird) bird.wants = true;
    if (slot === this.solo) this.boo();
    return null;
  }

  release(slot: Slot): null {
    const bird = this.bird(slot);
    if (bird) bird.wants = false;
    return null;
  }

  private boo(): void {
    const now = this.clock.time;
    if (this.finished || now < this.booReadyAt) return;
    this.booReadyAt = now + this.perRival(SCARE_RULES.booRestS);
    this.booAt = now;
    const near = this.birds.filter(
      (bird) => this.open(bird) && distance(bird, this.scarecrow) < SCARE_RULES.boo,
    );
    const { x, z } = this.scarecrow;
    this.pending.push({ type: 'boo', at: { x, z }, count: near.length });
    for (const bird of near) this.pending.push(this.scare(bird));
  }

  private open(bird: Bird): boolean {
    return !this.isAway(bird) && this.clock.time >= bird.safeUntil;
  }

  private scare(bird: Bird): ScareEvent {
    const now = this.clock.time;
    const points = this.perRival(SCARE_RULES.scared);
    this.board.add(this.solo, points);
    this.tally.count(this.solo, 'erschreckt');
    this.tally.count(bird.slot, 'geflohen');
    bird.awayUntil = now + SCARE_RULES.flyS;
    bird.safeUntil = bird.awayUntil + SCARE_RULES.safeS;
    bird.pecking = false;
    bird.peck = 0;
    bird.idle = 0;
    return { type: 'scared', who: bird, points };
  }

  step(dt: number): ScareEvent[] {
    if (this.finished) return [];
    const events = this.pending.splice(0);
    const before = this.clock.time;
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const corn of this.corn) {
      if (corn.grains >= SCARE_RULES.grains || now < corn.growAt) continue;
      corn.grains++;
      corn.growAt = now + SCARE_RULES.growS;
    }
    for (const bird of this.birds) {
      if (bird.awayUntil > before && bird.awayUntil <= now) this.land(bird, events);
      if (!this.isAway(bird)) this.stepBird(bird, dt, now, events);
    }
    const down = this.birds.filter((bird) => !this.isAway(bird) && !bird.pecking);
    resolveBumps(down, 0, { bodyRadius: 0.35, knockback: 0, stunS: 0 }, FIELD);
    this.watched = this.birds.some((bird) => this.sees(bird));
    if (!this.watched) this.stalk(dt);
    for (const bird of this.birds) {
      if (this.open(bird) && !this.watched && distance(bird, this.scarecrow) < SCARE_RULES.touch)
        events.push(this.scare(bird));
    }
    return events;
  }

  private stalk(dt: number): void {
    const who = this.scarecrow;
    if (!isMoving(who)) return;
    const speed = this.perRival(SCARE_RULES.scarecrow) * dt;
    who.heading = Math.atan2(who.stickX, who.stickY);
    Object.assign(
      who,
      clampToBounds(who.x + who.stickX * speed, who.z + who.stickY * speed, FIELD),
    );
  }

  /** Landet am Rand, der am weitesten von der Vogelscheuche weg ist. */
  private land(bird: Bird, events: ScareEvent[]): void {
    bird.x = (this.scarecrow.x > 0 ? -1 : 1) * (SCARE_RULES.halfX - 0.4);
    bird.z = Math.max(-SCARE_RULES.halfZ, Math.min(SCARE_RULES.halfZ, bird.z));
    bird.heading = Math.atan2(-bird.x, -bird.z);
    events.push({ type: 'back', who: bird });
  }

  private stepBird(bird: Bird, dt: number, now: number, events: ScareEvent[]): void {
    const corn = this.cornAt(bird);
    bird.pecking = bird.wants && corn !== null && corn.grains > 0;
    bird.idle = bird.pecking || isMoving(bird) ? 0 : bird.idle + dt;
    if (!bird.pecking || !corn) {
      bird.peck = 0;
      if (!isMoving(bird)) return;
      const speed = SCARE_RULES.crow * dt;
      bird.heading = Math.atan2(bird.stickX, bird.stickY);
      Object.assign(
        bird,
        clampToBounds(bird.x + bird.stickX * speed, bird.z + bird.stickY * speed, FIELD),
      );
      return;
    }
    bird.peck += dt;
    if (bird.peck < SCARE_RULES.peckS) return;
    bird.peck = 0;
    if (corn.grains === SCARE_RULES.grains) corn.growAt = now + SCARE_RULES.growS;
    corn.grains--;
    this.board.add(bird.slot, 1);
    this.tally.count(bird.slot, 'koerner');
    events.push({ type: 'grain', who: bird, corn });
  }
}
