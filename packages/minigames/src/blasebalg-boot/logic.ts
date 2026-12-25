/**
 * Logik von Blasebalg-Boot (rein, MG-218): Rundkurs um Bojen auf einem Teich. Zwei Blasebälge je
 * Boot: Der linke drückt das Boot nach rechts, der rechte nach links, beide kurz hintereinander
 * schieben geradeaus. Ein Balg füllt sich langsam; wer hämmert, pustet nur heiße Luft. Jeder Stoß
 * trifft auch Boote dicht daneben.
 */
import {
  RaceRules,
  arenaLayout,
  bounceBounds,
  bouncePucks,
  distance,
  driveVehicle,
  wrapAngle,
  type HighlightRule,
  type Point,
  type Racer,
  type Vehicle,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BOAT_RULES = {
  halfX: 7.6,
  halfZ: 5.2,
  radius: 0.6,
  /** Eine Boje ist umrundet, wenn das Boot ihr so nah kommt (m). */
  buoyReach: 1.5,
  /** So viele Bojen bis ins Ziel, je Boje zählt so viel. */
  legs: 12,
  perLeg: 10,
  /** Wasser: Widerstand längs und quer (1/s). */
  drag: 0.62,
  grip: 2.4,
  /** Voller Balg: Schub (m/s) und Drehung (rad/s), die Drehung klingt ab (1/s). */
  puff: 1.55,
  twist: 1.75,
  twistFade: 2.1,
  fillS: 0.55,
  /** Boote in dieser Nähe bekommen einen Teil des Stoßes ab. */
  spill: { reach: 1.9, share: 0.55 },
  bounce: 0.5,
} as const;

const R = BOAT_RULES;
export const POND = arenaLayout({ form: 'eckig', halfX: R.halfX, halfZ: R.halfZ });
/** Bojen in Fahrtreihenfolge, gegen den Uhrzeigersinn mit einem Knick in der Mitte. */
export const BUOYS: readonly Point[] = [
  { x: 5.6, z: -3 },
  { x: 5.6, z: 3.2 },
  { x: 0.6, z: 1 },
  { x: -5.4, z: 3.3 },
  { x: -5.6, z: -2.8 },
];

export interface Boat extends Vehicle, Racer {
  spin: number;
  /** Bojen bisher. */
  passed: number;
  /** Letzter Stoß je Balg (s). */
  readonly puffedAt: { a: number; b: number };
  legFrom: number;
}

export type BoatEvent =
  | {
      readonly type: 'puff';
      readonly slot: Slot;
      readonly side: 'a' | 'b';
      readonly power: number;
      /** Wer den Stoß mit abbekommen hat. */
      readonly also: readonly Slot[];
    }
  | { readonly type: 'buoy' | 'finish'; readonly slot: Slot }
  | { readonly type: 'bump'; readonly x: number; readonly z: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'mit', min: 4, text: (n, c) => `${n} pustet ${c}× andere mit an.` },
  { kind: 'top', stat: 'puste', min: 20, text: (n) => `${n} hat jetzt keine Puste mehr.` },
];

export class BoatLogic extends RaceRules<'mit' | 'puste'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.legs * R.perLeg;
  readonly boats: Boat[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.boats = slots.map((slot, index) => {
      const z = -3 + (index - (slots.length - 1) / 2) * 1.25;
      return {
        ...{ slot, x: -2.6, z, vx: 0, vz: 0, heading: Math.PI / 2, spin: 0, passed: 0 },
        ...{ distance: 0, legFrom: distance({ x: -2.6, z }, BUOYS[0] ?? { x: 0, z: 0 }) },
        puffedAt: { a: -9, b: -9 },
      };
    });
  }

  boat(slot: Slot): Boat | undefined {
    return this.boats.find((boat) => boat.slot === slot);
  }

  /** Die nächste Boje dieses Boots. */
  target(boat: Boat): Point {
    return BUOYS[boat.passed % BUOYS.length] ?? { x: 0, z: 0 };
  }

  /** Füllung eines Balgs, 0 … 1. */
  fill(boat: Boat, side: 'a' | 'b'): number {
    return Math.min(1, (this.clock.time - boat.puffedAt[side]) / R.fillS);
  }

  press(slot: Slot, side: 'a' | 'b'): BoatEvent | null {
    const boat = this.boat(slot);
    if (!boat || this.finished) return null;
    // Halb voll ist viel weniger als halb so stark.
    const power = this.fill(boat, side) ** 2;
    boat.puffedAt[side] = this.clock.time;
    this.blow(boat, side, power);
    const also: Slot[] = [];
    for (const other of this.boats) {
      if (other === boat || distance(other, boat) > R.spill.reach) continue;
      this.blow(other, side, power * R.spill.share);
      if (power > 0.5) also.push(other.slot);
    }
    this.tally.count(slot, 'puste');
    if (also.length > 0) this.tally.count(slot, 'mit', also.length);
    return { type: 'puff', slot, side, power, also };
  }

  step(dt: number): BoatEvent[] {
    if (this.finished) return [];
    const events: BoatEvent[] = [];
    this.clock.tick(dt);
    for (const boat of this.boats) {
      boat.heading = wrapAngle(boat.heading + boat.spin * dt);
      boat.spin *= Math.exp(-R.twistFade * dt);
      driveVehicle(boat, 0, dt, { speed: 0, pull: R.drag, grip: R.grip, turn: 0 });
      bounceBounds(boat, POND.bounds, R.radius, 0.35);
    }
    for (const { a, b, speed } of bouncePucks(this.boats, R.radius * 2, R.bounce)) {
      if (speed > 0.8) events.push({ type: 'bump', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    }
    for (const boat of this.boats) this.advance(boat, events);
    const winner = this.settle(this.boats);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private blow(boat: Boat, side: 'a' | 'b', power: number): void {
    boat.vx += Math.sin(boat.heading) * R.puff * power;
    boat.vz += Math.cos(boat.heading) * R.puff * power;
    // Heading wächst nach rechts: Der linke Balg (A) dreht rechtsherum.
    boat.spin += (side === 'a' ? 1 : -1) * R.twist * power;
  }

  /** Fortschritt: ganze Bojen plus Anteil am Weg zur nächsten. */
  private advance(boat: Boat, events: BoatEvent[]): void {
    const gap = distance(boat, this.target(boat));
    if (gap < R.buoyReach) {
      const from = this.target(boat);
      boat.passed++;
      boat.legFrom = distance(from, this.target(boat));
      events.push({ type: 'buoy', slot: boat.slot });
    }
    const way = Math.max(1, boat.legFrom - R.buoyReach);
    const left = Math.max(0, distance(boat, this.target(boat)) - R.buoyReach);
    const share = Math.max(0, Math.min(0.99, 1 - left / way));
    const now = (boat.passed + (boat.passed < R.legs ? share : 0)) * R.perLeg;
    boat.distance = Math.max(boat.distance, now);
  }
}
