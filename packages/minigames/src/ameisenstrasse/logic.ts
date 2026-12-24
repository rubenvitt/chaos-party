/**
 * Logik von Ameisenstraße (rein, MG-085): zwei runde Ameisenstraßen, innen und außen gegenläufig.
 * Wer in Laufrichtung einer freien Ameise läuft, reitet mit; zur Seite lenken heißt absteigen. Jeder folgt
 * Fähnchen in seiner Farbe. Es ist für alle derselbe Weg, nur um die Mitte gedreht.
 */
import {
  distance,
  gapToLead,
  headingOf,
  nearestWithin,
  polar,
  RaceRules,
  type HighlightRule,
  type Point,
  type Racer,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const AMEISEN_RULES = {
  radius: 8,
  flags: 12,
  flagReach: 1.25,
  /** Fähnchen pflücken dauert einen Moment. */
  pickS: 0.35,
  /** Mindestens so weit liegen zwei Fähnchen auseinander. */
  flagGap: 8.5,
  walk: 2.7,
  /** Aufholhilfe: Wer Fähnchen zurückliegt, geht etwas schneller. */
  hurry: { per: 0.2, max: 0.6 },
  roads: [
    { radius: 3.2, ants: 6, way: 1 },
    { radius: 6.3, ants: 11, way: -1 },
  ],
  ant: 5.8,
  grab: 0.8,
  /** So sehr muss die Richtung passen (Kosinus), damit man auf- bzw. nicht absteigt. */
  along: 0.5,
  /** Absteigen: so lange zur Seite lenken, dann so weit von der Ameise weg und kurz Ruhe. */
  offS: 0.05,
  offStep: 0.95,
  pauseS: 0.7,
  /** Jede wievielte Ameise trägt eine Beere; sie läuft mit ihrem Reiter in den Bau. */
  berryEvery: 5,
  nestS: 1.6,
  flipS: [7, 11],
  warnS: 1.2,
} as const;

const R = AMEISEN_RULES;

export interface Ant {
  readonly id: number;
  readonly road: number;
  readonly berry: boolean;
  angle: number;
  /** Auf dem Weg in den Bau: Abstand zur Mitte, sonst Straßenradius. */
  radius: number;
  rider: Slot | null;
  homing: boolean;
}

export interface Walker extends Racer {
  x: number;
  z: number;
  heading: number;
  stick: { x: number; y: number };
  ant: Ant | null;
  sideFor: number;
  freeAt: number;
  pickUntil: number;
  /** Im Bau, bis dahin. */
  nestUntil: number;
}

export interface Road {
  way: 1 | -1;
  flipAt: number;
  warned: boolean;
}

export type AmeisenEvent =
  | { readonly type: 'mount' | 'off' | 'berry' | 'nest' | 'finish'; readonly slot: Slot }
  | { readonly type: 'flag'; readonly slot: Slot; readonly at: Point }
  | { readonly type: 'warn' | 'flip'; readonly road: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'bau', min: 2, text: (n, c) => `${n} landet ${c}× im Ameisenbau.` },
  { kind: 'top', stat: 'ritt', min: 6, text: (n, c) => `${n} fährt ${c}× per Ameise.` },
];

export class AmeisenLogic extends RaceRules<'bau' | 'ritt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.flags;
  readonly walkers: Walker[];
  readonly ants: Ant[] = [];
  readonly roads: Road[];
  /** Weg des ersten Platzes; die anderen laufen ihn gedreht (`turnOf`). */
  readonly flags: { readonly angle: number; readonly radius: number }[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.roads = R.roads.map(({ way }) => ({ way, flipAt: this.nextFlip(), warned: false }));
    R.roads.forEach(({ radius, ants }, road) => {
      for (let n = 0; n < ants; n++) {
        const id = this.ants.length;
        const berry = id % R.berryEvery === 1;
        const angle = (n / ants) * Math.PI * 2;
        this.ants.push({ id, road, berry, angle, radius, rider: null, homing: false });
      }
    });
    let last: Point | null = null;
    while (this.flags.length < R.flags) {
      const flag = { angle: rng.next() * Math.PI * 2, radius: 2.2 + rng.next() * 5 };
      const at = polar(flag.angle, flag.radius);
      if (last && distance(at, last) < R.flagGap) continue;
      this.flags.push(flag);
      last = at;
    }
    this.walkers = slots.map((slot) => {
      const { angle = 0 } = this.flags[0] ?? {};
      // Start auf der anderen Seite vom ersten Fähnchen, kurz vor der Mitte.
      const at = polar(angle + this.turnOf(slot) + Math.PI, 1.4);
      return {
        ...{ slot, distance: 0, ...at, heading: headingOf(-at.x, -at.z), stick: { x: 0, y: 0 } },
        ...{ ant: null, sideFor: 0, freeAt: 0, pickUntil: 0, nestUntil: 0 },
      };
    });
  }

  walker(slot: Slot): Walker | undefined {
    return this.walkers.find((walker) => walker.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const walker = this.walker(slot);
    if (walker) walker.stick = { x, y };
  }

  /** Das nächste Fähnchen dieses Platzes, mit `skip` = 1 das übernächste. */
  flagFor(walker: Walker, skip = 0): Point | null {
    const flag = this.flags[walker.distance + skip];
    return flag ? polar(flag.angle + this.turnOf(walker.slot), flag.radius) : null;
  }

  /** Läuft er ungefähr dorthin, wohin die Ameise will? Quer kommt man einfach vorbei. */
  private sameWay({ stick }: Walker, ant: Ant): boolean {
    const dir = this.dirOf(ant);
    return stick.x * dir.x + stick.y * dir.z > R.along * Math.hypot(stick.x, stick.y);
  }

  private turnOf(slot: Slot): number {
    return (this.slots.indexOf(slot) / this.slots.length) * Math.PI * 2;
  }

  /** Laufrichtung einer Ameise als Einheitsvektor. */
  dirOf(ant: Ant): Point {
    if (ant.homing) return { x: -Math.cos(ant.angle), z: -Math.sin(ant.angle) };
    const way = this.roads[ant.road]?.way ?? 1;
    return { x: -Math.sin(ant.angle) * way, z: Math.cos(ant.angle) * way };
  }

  step(dt: number): AmeisenEvent[] {
    if (this.finished) return [];
    const events: AmeisenEvent[] = [];
    this.clock.tick(dt);
    this.stepRoads(events);
    for (const ant of this.ants) this.stepAnt(ant, dt, events);
    for (const walker of this.walkers) this.stepWalker(walker, dt, events);
    const winner = this.settle(this.walkers);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private stepRoads(events: AmeisenEvent[]): void {
    const now = this.clock.time;
    this.roads.forEach((road, index) => {
      if (!road.warned && now >= road.flipAt - R.warnS) {
        road.warned = true;
        events.push({ type: 'warn', road: index });
      }
      if (now < road.flipAt) return;
      Object.assign(road, { way: -road.way, warned: false, flipAt: this.nextFlip() });
      events.push({ type: 'flip', road: index });
    });
  }

  private stepAnt(ant: Ant, dt: number, events: AmeisenEvent[]): void {
    const home = R.roads[ant.road]?.radius ?? 0;
    if (!ant.homing) {
      const way = this.roads[ant.road]?.way ?? 1;
      // Nach einem Besuch im Bau läuft sie zurück auf ihre Straße.
      ant.radius = Math.min(home, ant.radius + R.ant * dt);
      ant.angle += (way * R.ant * dt) / home;
      return;
    }
    ant.radius -= R.ant * dt;
    if (ant.radius > 0.3) return;
    const walker = this.walkers.find(({ slot }) => slot === ant.rider);
    Object.assign(ant, { radius: 0.3, homing: false, rider: null });
    if (!walker) return;
    const now = this.clock.time;
    Object.assign(walker, { ant: null, x: 0, z: 0, nestUntil: now + R.nestS });
    walker.freeAt = walker.nestUntil + R.pauseS;
    this.tally.count(walker.slot, 'bau');
    events.push({ type: 'nest', slot: walker.slot });
  }

  private stepWalker(walker: Walker, dt: number, events: AmeisenEvent[]): void {
    const now = this.clock.time;
    if (now < walker.nestUntil) return;
    if (now < walker.pickUntil) return;
    if (walker.ant) this.ride(walker, walker.ant, dt, events);
    else this.walk(walker, dt, events);
    const flag = this.flagFor(walker);
    if (!flag || distance(walker, flag) > R.flagReach) return;
    walker.distance++;
    if (!walker.ant) walker.pickUntil = now + R.pickS;
    events.push({ type: 'flag', slot: walker.slot, at: flag });
  }

  private walk(walker: Walker, dt: number, events: AmeisenEvent[]): void {
    const { stick } = walker;
    const hurry = Math.min(R.hurry.max, gapToLead(walker, this.walkers) * R.hurry.per);
    const speed = R.walk * (1 + hurry);
    walker.x += stick.x * speed * dt;
    walker.z += stick.y * speed * dt;
    const far = Math.hypot(walker.x, walker.z) / (R.radius - 0.4);
    if (far > 1) Object.assign(walker, { x: walker.x / far, z: walker.z / far });
    if (Math.hypot(stick.x, stick.y) > 0.2) walker.heading = headingOf(stick.x, stick.y);
    if (this.clock.time < walker.freeAt) return;
    const spots = this.ants
      .filter((ant) => ant.rider === null && (ant.berry || this.sameWay(walker, ant)))
      .map((ant) => ({ ant, ...polar(ant.angle, ant.radius) }));
    const found = nearestWithin(spots, walker, R.grab);
    if (!found) return;
    const { ant } = found;
    ant.rider = walker.slot;
    ant.homing = ant.berry;
    Object.assign(walker, { ant, sideFor: 0 });
    this.tally.count(walker.slot, 'ritt');
    events.push({ type: ant.berry ? 'berry' : 'mount', slot: walker.slot });
  }

  private ride(walker: Walker, ant: Ant, dt: number, events: AmeisenEvent[]): void {
    const { stick } = walker;
    const dir = this.dirOf(ant);
    Object.assign(walker, polar(ant.angle, ant.radius), { heading: headingOf(dir.x, dir.z) });
    if (ant.homing) return;
    const push = Math.hypot(stick.x, stick.y);
    const along = push > 0.4 ? (stick.x * dir.x + stick.y * dir.z) / push : 1;
    walker.sideFor = along < R.along ? walker.sideFor + dt : 0;
    if (walker.sideFor < R.offS) return;
    walker.x += (stick.x / push) * R.offStep;
    walker.z += (stick.y / push) * R.offStep;
    ant.rider = null;
    Object.assign(walker, { ant: null, freeAt: this.clock.time + R.pauseS });
    events.push({ type: 'off', slot: walker.slot });
  }

  private nextFlip(): number {
    return this.clock.time + R.flipS[0] + this.rng.next() * (R.flipS[1] - R.flipS[0]);
  }
}
