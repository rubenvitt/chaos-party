/**
 * Logik vom Busch-Versteck (rein, MG-170): Viele Büsche hüpfen über die Wiese, in einigen steckt
 * jemand. Beeren gibt es beim Drüberhüpfen, und jeder Biss raschelt. Eine Person sucht und
 * stupst. Falscher Busch: Ein Igel piekst. Auch echte Büsche naschen, nur seltener.
 */
import {
  createWalker,
  distance,
  isMoving,
  isStunned,
  keepApart,
  setWalkerStick,
  SoloRules,
  strollRules,
  stepWalker,
  stunWalker,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BUSH_RULES = {
  halfX: 6.4,
  halfZ: 3.9,
  /** Büsche insgesamt gegen eine, zwei, drei versteckte Personen. */
  bushes: [10, 11, 13],
  bush: 1.9,
  seeker: 3.4,
  berries: 5,
  berryBackS: 1.2,
  grab: 0.6,
  /** Echte Büsche ruhen bis zu … s und wollen so oft zu einer Beere. */
  pauseS: 2,
  hungry: 0.4,
  /** So lange raschelt es nach einem Biss oder einer Finte. */
  rustleS: 1.1,
  decoyRestS: 3.5,
  /** Wer so lange stillsteht, bekommt Vögel. Echte Büsche ruhen nie so lange. */
  birdS: 3.4,
  poke: 1.25,
  pokeRestS: 0.5,
  hedgehogS: 1.7,
  found: [4, 4, 4],
  berry: [1, 1, 1],
} as const;

const MEADOW: Bounds = { kind: 'rect', halfX: BUSH_RULES.halfX, halfZ: BUSH_RULES.halfZ };

export interface Bush extends WalkerState {
  readonly id: number;
  /** Wer darin steckt; `null` = nur ein Busch. */
  owner: Slot | null;
  rustleUntil: number;
  stillSince: number;
  /** Ziel eines echten Busches und Ruhe bis … */
  goal: Point;
  restUntil: number;
}

export interface Berry extends Point {
  readonly id: number;
  readyAt: number;
}

export type BushEvent =
  | { readonly type: 'berry'; readonly bush: Bush }
  | { readonly type: 'rustle' | 'hedgehog' | 'miss'; readonly at: Point }
  | {
      readonly type: 'found';
      readonly at: Point;
      readonly slot: Slot;
      readonly points: number;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'gefunden',
    min: 3,
    text: (name, n) => `${name} findet ${n} falsche Büsche.`,
  },
  {
    kind: 'top',
    stat: 'beeren',
    min: 6,
    text: (name, n) => `${name} nascht heimlich ${n} Beeren.`,
  },
  { kind: 'top', stat: 'igel', min: 3, text: (name, n) => `${name} stupst ${n}× einen Igel.` },
];

export class BushLogic extends SoloRules<'gefunden' | 'beeren' | 'igel'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly seeker = createWalker(0, -BUSH_RULES.halfZ, 0);
  readonly bushes: readonly Bush[];
  readonly berries: Berry[];
  private readonly decoyAt = new Map<Slot, number>();
  private pokeAt = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, solo?: Slot) {
    super(slots, rng, timeLimitMs, solo);
    const total = this.perRival(BUSH_RULES.bushes);
    this.bushes = Array.from({ length: total }, (_, id) => {
      const at = this.spot();
      return {
        ...createWalker(at.x, at.z, rng.next() * 6),
        ...{ id, owner: null, rustleUntil: 0, stillSince: 0, goal: at, restUntil: rng.next() },
      };
    });
    for (const slot of this.rest) this.hide(slot);
    this.berries = Array.from({ length: BUSH_RULES.berries }, (_, id) => {
      return { id, readyAt: 1, ...this.spot() };
    });
  }

  private spot(): Point {
    const side = () => this.rng.next() * 2 - 1;
    return { x: side() * (BUSH_RULES.halfX - 0.6), z: side() * (BUSH_RULES.halfZ - 0.6) };
  }

  /** Steckt `slot` in einen freien Busch, möglichst weit weg von der suchenden Person. */
  private hide(slot: Slot): void {
    const free = this.bushes
      .filter((bush) => bush.owner === null)
      .sort((a, b) => distance(b, this.seeker) - distance(a, this.seeker));
    const bush = free[this.rng.int(0, Math.floor(free.length / 2))];
    if (!bush) return;
    bush.owner = slot;
    bush.stillSince = this.clock.time;
    setWalkerStick(bush, 0, 0);
  }

  bushOf(slot: Slot): Bush | undefined {
    return this.bushes.find((bush) => bush.owner === slot);
  }

  rustles(bush: Bush): boolean {
    return this.clock.time < bush.rustleUntil;
  }

  hasBirds(bush: Bush): boolean {
    return this.clock.time - bush.stillSince > BUSH_RULES.birdS;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = slot === this.solo ? this.seeker : this.bushOf(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): BushEvent | null {
    if (this.finished) return null;
    return slot === this.solo ? this.poke() : this.decoy(slot);
  }

  /** Lässt den nächsten anderen Busch rascheln. */
  private decoy(slot: Slot): BushEvent | null {
    const now = this.clock.time;
    const me = this.bushOf(slot);
    if (!me || now < (this.decoyAt.get(slot) ?? 0)) return null;
    const other = this.nearestBush(me, (bush) => bush.owner === null && !this.rustles(bush));
    if (!other) return null;
    this.decoyAt.set(slot, now + BUSH_RULES.decoyRestS);
    other.rustleUntil = now + BUSH_RULES.rustleS;
    return { type: 'rustle', at: other };
  }

  nearestBush(at: Point, fits: (bush: Bush) => boolean = () => true): Bush | undefined {
    return this.bushes
      .filter((bush) => bush !== at && fits(bush))
      .sort((a, b) => distance(a, at) - distance(b, at))[0];
  }

  private poke(): BushEvent | null {
    const now = this.clock.time;
    const { seeker } = this;
    if (now < this.pokeAt || isStunned(seeker, now)) return null;
    this.pokeAt = now + BUSH_RULES.pokeRestS;
    const bush = this.nearestBush(seeker);
    if (!bush || distance(bush, seeker) > BUSH_RULES.poke) return { type: 'miss', at: seeker };
    const at = { x: bush.x, z: bush.z };
    const slot = bush.owner;
    if (slot === null) {
      stunWalker(seeker, now, BUSH_RULES.hedgehogS);
      this.tally.count(this.solo, 'igel');
      return { type: 'hedgehog', at };
    }
    const points = this.perRival(BUSH_RULES.found);
    this.board.add(this.solo, points);
    this.tally.count(this.solo, 'gefunden');
    bush.owner = null;
    bush.rustleUntil = 0;
    bush.goal = this.spot();
    this.hide(slot);
    return { type: 'found', at, slot, points };
  }

  step(dt: number): BushEvent[] {
    if (this.finished) return [];
    const events: BushEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    stepWalker(this.seeker, dt, now, strollRules(BUSH_RULES.seeker), MEADOW);
    for (const bush of this.bushes) {
      if (bush.owner === null) this.wander(bush, now);
      stepWalker(bush, dt, now, strollRules(BUSH_RULES.bush), MEADOW);
      if (isMoving(bush)) bush.stillSince = now;
      this.nibble(bush, now, events);
    }
    keepApart(this.bushes, 0.5, MEADOW);
    return events;
  }

  private wander(bush: Bush, now: number): void {
    if (now < bush.restUntil) {
      setWalkerStick(bush, 0, 0);
      return;
    }
    const [dx, dz] = [bush.goal.x - bush.x, bush.goal.z - bush.z];
    const far = Math.hypot(dx, dz);
    if (far > 0.3 && this.rng.next() > 0.003) {
      setWalkerStick(bush, dx / far, dz / far);
      return;
    }
    const berry = this.rng.next() < BUSH_RULES.hungry ? this.rng.pick(this.berries) : null;
    bush.goal = berry ? { x: berry.x, z: berry.z } : this.spot();
    bush.restUntil = now + this.rng.next() * BUSH_RULES.pauseS;
  }

  private nibble(bush: Bush, now: number, events: BushEvent[]): void {
    for (const berry of this.berries) {
      if (now < berry.readyAt || distance(berry, bush) > BUSH_RULES.grab) continue;
      Object.assign(berry, this.spot(), { readyAt: now + BUSH_RULES.berryBackS });
      bush.rustleUntil = now + BUSH_RULES.rustleS;
      if (bush.owner !== null) {
        this.board.add(bush.owner, this.perRival(BUSH_RULES.berry));
        this.tally.count(bush.owner, 'beeren');
      }
      events.push({ type: 'berry', bush });
    }
  }
}
