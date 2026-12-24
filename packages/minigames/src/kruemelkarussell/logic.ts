/**
 * Logik von Krümelkarussell (rein, MG-004): Eine Torte dreht sich mit wechselndem Tempo. In der
 * Mitte bröseln Krümel, die mitdrehen und nach außen rutschen, bis sie hinunterfallen. Figuren
 * laufen gegen die Drehung an; wer über den Rand gerät, ist kurz weg und verliert Punkte. Jeder
 * Tempowechsel kündigt sich an.
 */
import {
  MatchRules,
  Spawner,
  createWalker,
  nearestWithin,
  polar,
  resolveBumps,
  setWalkerStick,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KARUSSELL_RULES = {
  radius: 5.6,
  height: 1.2,
  speed: 4.7,
  /** Drehtempo (rad/s) je Abschnitt, Vorzeichen würfelt das Spiel; Finale schneller. */
  spins: [0.35, 0.5, 0.65],
  finaleSpin: 0.8,
  phaseS: 5,
  warnS: 1,
  /** So schnell passt sich die Torte dem neuen Tempo an (rad/s²). */
  spinUp: 1.1,
  /** Rutschen nach außen: Anteil von ω² · r für Figuren und Krümel, dazu ein Grundrutschen. */
  slideFigure: 0.75,
  slideCrumb: 0.7,
  crumbCreep: 0.45,
  collectRadius: 0.75,
  cherryChance: 0.14,
  cherryPoints: 4,
  fallPoints: 3,
  fallS: 1.5,
  finaleS: 7,
} as const;

const SPAWNS = { firstS: 0.3, everyS: 0.4, finaleEveryS: 0.28, warnS: 0 } as const;
const BUMP = { bodyRadius: 0.45, knockback: 0, stunS: 0 };
/** Rempler halten niemanden auf der Torte fest, darum weiter als der Rand. */
const BUMP_BOUNDS = { kind: 'circle', radius: KARUSSELL_RULES.radius + 1 } as const;

export interface Rider extends WalkerState {
  readonly slot: Slot;
  /** Hinuntergefallen bis zu dieser Spielzeit. */
  outUntil: number;
}

export interface Crumb {
  readonly id: number;
  x: number;
  z: number;
  readonly cherry: boolean;
  readonly bornAt: number;
}

export type KarussellEvent =
  | { readonly type: 'spawn' | 'lost'; readonly crumb: Crumb }
  | { readonly type: 'collect'; readonly crumb: Crumb; readonly slot: Slot }
  | { readonly type: 'fall'; readonly who: Rider }
  | { readonly type: 'warn' | 'finale' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'kirsche', min: 2, text: (name, n) => `${name} schnappt ${n} Kirschen.` },
  { kind: 'top', stat: 'sturz', min: 2, text: (name, n) => `${name} fliegt ${n}× von der Torte.` },
  { kind: 'top', stat: 'kruemel', min: 8, text: (name, n) => `${name} futtert ${n} Krümel.` },
];

/** Bewegung der Tortenoberfläche an `at` samt Rutschen nach außen. */
export function drift(at: Point, omega: number, slide: number, creep = 0): Point {
  const r = Math.hypot(at.x, at.z);
  const out = omega * omega * slide + (r > 0.05 ? creep / r : 0);
  return { x: -omega * at.z + at.x * out, z: omega * at.x + at.z * out };
}

export class KarussellLogic extends MatchRules<'kirsche' | 'sturz' | 'kruemel'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly riders: Rider[];
  readonly crumbs: Crumb[] = [];
  private readonly spawner = new Spawner(SPAWNS);
  /** Aktuelles und nächstes Drehtempo, aufsummierter Winkel der Torte. */
  omega = 0;
  target = 0.35;
  angle = 0;
  private upcoming: number | null = null;
  private nextPhaseAt: number = KARUSSELL_RULES.phaseS;
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, KARUSSELL_RULES.finaleS);
    if (rng.next() < 0.5) this.target = -this.target;
    this.riders = slots.map((slot, index) => {
      const { x, z } = polar(((index + 0.5) / slots.length) * Math.PI * 2, 2.6);
      return { slot, ...createWalker(x, z), outUntil: 0 };
    });
  }

  rider(slot: Slot): Rider | undefined {
    return this.riders.find((rider) => rider.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const rider = this.rider(slot);
    if (rider) setWalkerStick(rider, x, y);
  }

  isOut(rider: Rider): boolean {
    return this.clock.time < rider.outUntil;
  }

  /** Angekündigtes Drehtempo oder `null`. */
  get announced(): number | null {
    return this.upcoming;
  }

  step(dt: number): KarussellEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: KarussellEvent[] = [];
    if (clock.tick(dt).finaleStarted) {
      events.push({ type: 'finale' });
      this.nextPhaseAt = clock.time + KARUSSELL_RULES.warnS;
    }
    const now = clock.time;
    this.turn(now, dt, events);
    for (let n = this.spawner.poll(now, clock.finale, clock.limitS); n > 0; n--) {
      const cherry = this.rng.next() < KARUSSELL_RULES.cherryChance;
      const at = polar(this.rng.next() * Math.PI * 2, 0.4 + this.rng.next() * 1.2);
      const crumb: Crumb = { id: this.nextId++, ...at, cherry, bornAt: now };
      this.crumbs.push(crumb);
      events.push({ type: 'spawn', crumb });
    }
    for (const crumb of [...this.crumbs]) {
      const { slideCrumb, crumbCreep, radius } = KARUSSELL_RULES;
      const flow = drift(crumb, this.omega, slideCrumb, crumbCreep);
      crumb.x += flow.x * dt;
      crumb.z += flow.z * dt;
      if (Math.hypot(crumb.x, crumb.z) > radius) this.drop(crumb, events, null);
    }
    const riding = this.riders.filter((rider) => this.ride(rider, now, dt, events));
    resolveBumps(riding, now, BUMP, BUMP_BOUNDS);
    for (const crumb of [...this.crumbs]) {
      const rider = nearestWithin(riding, crumb, KARUSSELL_RULES.collectRadius);
      if (rider) this.drop(crumb, events, rider.slot);
    }
    return events;
  }

  /** Neues Tempo ansagen, übernehmen und die Torte weich dorthin drehen. */
  private turn(now: number, dt: number, events: KarussellEvent[]): void {
    const { rng } = this;
    const { spins, finaleSpin, phaseS, warnS, spinUp } = KARUSSELL_RULES;
    if (this.upcoming === null && now >= this.nextPhaseAt - warnS) {
      const pick = spins[Math.floor(rng.next() * spins.length)] ?? 0.5;
      const size = this.clock.finale ? finaleSpin : pick;
      this.upcoming =
        rng.next() < 0.6 ? -Math.sign(this.target) * size : this.target < 0 ? -size : size;
      events.push({ type: 'warn' });
    }
    if (this.upcoming !== null && now >= this.nextPhaseAt) {
      this.target = this.upcoming;
      this.upcoming = null;
      this.nextPhaseAt = now + phaseS;
    }
    const gap = this.target - this.omega;
    this.omega += Math.sign(gap) * Math.min(Math.abs(gap), spinUp * dt);
    this.angle += this.omega * dt;
  }

  /** Bewegt eine Figur; `false`, wenn sie gerade nicht auf der Torte ist. */
  private ride(rider: Rider, now: number, dt: number, events: KarussellEvent[]): boolean {
    if (now < rider.outUntil) return false;
    const { speed, slideFigure, radius, fallS, fallPoints } = KARUSSELL_RULES;
    const flow = drift(rider, this.omega, slideFigure);
    rider.x += (flow.x + rider.stickX * speed) * dt;
    rider.z += (flow.z + rider.stickY * speed) * dt;
    if (Math.hypot(rider.stickX, rider.stickY) > 0.15) {
      rider.heading = Math.atan2(rider.stickX, rider.stickY);
    }
    if (Math.hypot(rider.x, rider.z) <= radius) return true;
    events.push({ type: 'fall', who: { ...rider } });
    rider.outUntil = now + fallS;
    this.board.add(rider.slot, -fallPoints);
    this.tally.count(rider.slot, 'sturz');
    Object.assign(rider, polar(Math.atan2(rider.z, rider.x), radius * 0.6));
    return false;
  }

  private drop(crumb: Crumb, events: KarussellEvent[], slot: Slot | null): void {
    this.crumbs.splice(this.crumbs.indexOf(crumb), 1);
    if (slot === null) {
      events.push({ type: 'lost', crumb });
      return;
    }
    this.board.add(slot, crumb.cherry ? KARUSSELL_RULES.cherryPoints : 1);
    this.tally.count(slot, crumb.cherry ? 'kirsche' : 'kruemel');
    events.push({ type: 'collect', crumb, slot });
  }
}
