/**
 * Logik von Wackelfloß (rein, MG-021): Das Floß neigt sich zum Schwerpunkt der Figuren, alles an
 * Deck rutscht mit – auch die Fische, die an Bord springen. Angekündigte Baumstämme rammen eine
 * Seite und werfen alle zurück, die sich nicht festkrallen. Wer in jemanden hineinläuft, schubst.
 */
import {
  MatchRules,
  Spawner,
  bouncePucks,
  comeBack,
  createShover,
  fallOut,
  insideBounds,
  isMoving,
  isOut,
  isSafe,
  nearestWithin,
  randomInBounds,
  returners,
  setWalkerStick,
  shove,
  stepShover,
  type Bounds,
  type HighlightRule,
  type Point,
  type Shover,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FLOSS_RULES = {
  halfX: 4.4,
  halfZ: 3,
  speed: 3.9,
  friction: 2.6,
  /** Neigung: folgt dem Schwerpunkt; `slide` = Rutsch-Beschleunigung bei voller Neigung. */
  tiltRate: 1.8,
  slide: 9,
  fishSlide: 2.2,
  maxFish: 5,
  catchRadius: 0.95,
  /** Baumstamm: Ankündigung, Pausen dazwischen, Wucht, Lohn fürs Aushalten. */
  warnS: 1.5,
  restS: [2.6, 3.8],
  finaleRestS: [1.2, 1.8],
  ram: 7.5,
  ridePoints: 1,
  /** Festkrallen braucht einen Moment und hält nur so lange; danach müssen die Hände ausruhen. */
  gripS: 2.2,
  gripRestS: 0.8,
  bump: 4.2,
  bumpEveryS: 0.7,
  bodyRadius: 0.45,
  fallPoints: 2,
  pushPoints: 2,
  creditS: 1.8,
  outS: 1.6,
  graceS: 1.2,
  finaleS: 9,
} as const;

const DECK: Bounds = { kind: 'rect', halfX: FLOSS_RULES.halfX, halfZ: FLOSS_RULES.halfZ };
const FISH = { firstS: 0.8, everyS: 1.05, finaleEveryS: 0.8, warnS: 0 } as const;

export interface Rafter extends Shover {
  /** Seit wann festgekrallt (`null` = frei) und ab wann es wieder geht. */
  gripAt: number | null;
  gripReadyAt: number;
  bumpReadyAt: number;
}

export interface Fish {
  readonly id: number;
  readonly bornAt: number;
  x: number;
  z: number;
}

/** Baumstamm von der Seite `from` (Einheitsvektor), rammt bei `hitAt`. */
export interface Log {
  readonly serial: number;
  readonly from: Point;
  readonly hitAt: number;
}

export type FlossEvent =
  | { readonly type: 'finale' | 'log' }
  | { readonly type: 'fish' | 'fish-gone'; readonly fish: Fish }
  | { readonly type: 'catch'; readonly fish: Fish; readonly who: Rafter }
  | { readonly type: 'ram'; readonly from: Point; readonly held: readonly Rafter[] }
  | { readonly type: 'bump' | 'back' | 'fall'; readonly who: Rafter };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'stamm', min: 3, text: (name, n) => `${name} trotzt ${n} Baumstämmen.` },
  { kind: 'top', stat: 'bad', min: 2, text: (name, n) => `${name} geht ${n}× baden.` },
  { kind: 'top', stat: 'schubs', text: (name, n) => `${name} schubst ${n}× jemanden ins Wasser.` },
  { kind: 'top', stat: 'fisch', min: 6, text: (name, n) => `${name} fängt ${n} Fische.` },
];

const SIDES: readonly Point[] = [
  { x: -1, z: 0 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
];

export class FlossLogic extends MatchRules<'stamm' | 'bad' | 'schubs' | 'fisch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly rafters: Rafter[];
  readonly fish: Fish[] = [];
  /** Neigung −1…1 je Achse; positiv = diese Seite ist unten. */
  readonly tilt = { x: 0, z: 0 };
  log: Log | null = null;
  private logAt = 3;
  private serial = 0;
  private nextId = 1;
  private readonly spawner = new Spawner(FISH);

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, FLOSS_RULES.finaleS);
    this.rafters = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 5;
      const body = createShover(slot, x, index % 2 ? 0.8 : -0.8);
      return { ...body, gripAt: null, gripReadyAt: 0, bumpReadyAt: 0 };
    });
  }

  rafter(slot: Slot): Rafter | undefined {
    return this.rafters.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.rafter(slot);
    if (who) setWalkerStick(who, x, y);
  }

  grip(slot: Slot, on: boolean): void {
    const who = this.rafter(slot);
    const now = this.clock.time;
    if (!who) return;
    if (!on) this.loosen(who, now);
    else if (who.gripAt === null && now >= who.gripReadyAt && !isOut(who)) who.gripAt = now;
  }

  step(dt: number): FlossEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: FlossEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    this.lean(now, dt);
    this.swim(now, dt, events);
    for (const who of this.rafters) this.move(who, now, dt);
    this.jostle(now, events);
    this.drive(now, events);
    for (const who of this.rafters) {
      if (isOut(who) || insideBounds(who.x, who.z, DECK, -0.15)) continue;
      const by = fallOut(who, now, FLOSS_RULES.outS, FLOSS_RULES.creditS);
      who.gripAt = null;
      this.board.add(who.slot, -FLOSS_RULES.fallPoints);
      this.tally.count(who.slot, 'bad');
      if (by !== null) {
        this.board.add(by, FLOSS_RULES.pushPoints);
        this.tally.count(by, 'schubs');
      }
      events.push({ type: 'fall', who });
    }
    for (const who of returners(this.rafters, now)) {
      comeBack(who, { x: -this.tilt.x * 1.5, z: -this.tilt.z }, now, FLOSS_RULES.graceS);
      events.push({ type: 'back', who });
    }
    return events;
  }

  /** Das Floß neigt sich zum Schwerpunkt aller, die an Deck sind. */
  private lean(now: number, dt: number): void {
    const { halfX, halfZ, tiltRate } = FLOSS_RULES;
    const crew = this.rafters.filter((who) => !isOut(who));
    const mean = (pick: (who: Rafter) => number) =>
      crew.reduce((sum, who) => sum + pick(who), 0) / Math.max(1, crew.length);
    const blend = Math.min(1, tiltRate * dt);
    const sway = Math.sin(now * 1.7) * 0.1;
    this.tilt.x += (mean((who) => who.x) / halfX + sway - this.tilt.x) * blend;
    this.tilt.z += (mean((who) => who.z) / halfZ - this.tilt.z) * blend;
  }

  private swim(now: number, dt: number, events: FlossEvent[]): void {
    const { clock, tilt, rng } = this;
    for (let n = this.spawner.poll(now, clock.finale, clock.limitS); n > 0; n--) {
      if (this.fish.length >= FLOSS_RULES.maxFish) continue;
      const fish = { id: this.nextId++, bornAt: now, ...randomInBounds(() => rng.next(), DECK, 1) };
      this.fish.push(fish);
      events.push({ type: 'fish', fish });
    }
    const free = (who: Rafter) => !isOut(who) && who.gripAt === null;
    for (const fish of [...this.fish]) {
      fish.x += tilt.x * FLOSS_RULES.fishSlide * dt;
      fish.z += tilt.z * FLOSS_RULES.fishSlide * dt;
      const who = nearestWithin(this.rafters, fish, FLOSS_RULES.catchRadius, free);
      if (!who && insideBounds(fish.x, fish.z, DECK)) continue;
      this.fish.splice(this.fish.indexOf(fish), 1);
      if (who) {
        this.board.add(who.slot, 1);
        this.tally.count(who.slot, 'fisch');
        events.push({ type: 'catch', fish, who });
      } else events.push({ type: 'fish-gone', fish });
    }
  }

  private move(who: Rafter, now: number, dt: number): void {
    if (isOut(who)) return;
    if (who.gripAt !== null) {
      if (now - who.gripAt > FLOSS_RULES.gripS) this.loosen(who, now);
      who.vx = who.vz = 0;
      return;
    }
    who.vx += this.tilt.x * FLOSS_RULES.slide * dt;
    who.vz += this.tilt.z * FLOSS_RULES.slide * dt;
    stepShover(who, dt, now, FLOSS_RULES);
  }

  private loosen(who: Rafter, now: number): void {
    if (who.gripAt === null) return;
    who.gripAt = null;
    who.gripReadyAt = now + FLOSS_RULES.gripRestS;
  }

  /** Hineinlaufen schubst; wer sich festkrallt, bleibt stehen. */
  private jostle(now: number, events: FlossEvent[]): void {
    const reach = FLOSS_RULES.bodyRadius * 2;
    const crew = this.rafters.filter((who) => !isOut(who));
    for (const who of crew) {
      if (who.gripAt !== null || now < who.bumpReadyAt || !isMoving(who)) continue;
      const other = nearestWithin(crew, who, reach + 0.1, (o) => o !== who && !isSafe(o, now));
      if (!other) continue;
      const [dx, dz] = [other.x - who.x, other.z - who.z];
      if (dx * who.stickX + dz * who.stickY < 0.5 * Math.hypot(dx, dz)) continue;
      who.bumpReadyAt = now + FLOSS_RULES.bumpEveryS;
      if (other.gripAt !== null) continue;
      shove(other, dx, dz, FLOSS_RULES.bump, who.slot, now);
      events.push({ type: 'bump', who: other });
    }
    const fixed = crew.filter((who) => who.gripAt !== null).map(({ x, z }) => ({ x, z }));
    bouncePucks(crew, reach, 0);
    // Festgekrallte lassen sich nicht wegschieben.
    for (const who of crew)
      if (who.gripAt !== null) Object.assign(who, fixed.shift(), { vx: 0, vz: 0 });
  }

  private drive(now: number, events: FlossEvent[]): void {
    const { rng, clock, log } = this;
    const { warnS, restS, finaleRestS, ram, ridePoints } = FLOSS_RULES;
    if (!log) {
      if (now < this.logAt || !clock.fitsBeforeEnd(warnS + 0.5)) return;
      const from = SIDES[Math.floor(rng.next() * SIDES.length)] ?? { x: -1, z: 0 };
      this.log = { serial: ++this.serial, from, hitAt: now + warnS };
      events.push({ type: 'log' });
      return;
    }
    if (now < log.hitAt) return;
    const held: Rafter[] = [];
    for (const who of this.rafters) {
      if (isOut(who)) continue;
      if (who.gripAt !== null) {
        held.push(who);
        this.board.add(who.slot, ridePoints);
        this.tally.count(who.slot, 'stamm');
      } else if (!isSafe(who, now)) shove(who, -log.from.x, -log.from.z, ram, null, now);
    }
    this.tilt.x -= log.from.x * 0.5;
    this.tilt.z -= log.from.z * 0.5;
    events.push({ type: 'ram', from: log.from, held });
    this.log = null;
    const [min, max] = clock.finale ? finaleRestS : restS;
    this.logAt = now + min + rng.next() * (max - min);
  }
}
