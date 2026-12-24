/**
 * Logik von Frisbee-Hund (rein, MG-064): Alle werfen von der Grundlinie auf die Wiese, wo je Platz
 * ein eigener Hund wartet. Im Flug lenkt der Stick die Scheibe; der Hund springt nur, wenn sie
 * eine Kurve geflogen ist. A im Flug lässt ein Würstchen fallen, das fremde Hunde anlockt.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FRISBEE_RULES = {
  halfX: 7.5,
  farZ: 11,
  /** Größter Winkel beim Abwurf und wie schnell der Pfeil dreht (Radiant). */
  maxAngle: 0.85,
  aimTurn: 2,
  speed: 6.5,
  /** So schnell dreht die Scheibe bei vollem Stick (Radiant/s). */
  steer: 1.2,
  flightS: 2.3,
  restS: 0.45,
  catchR: 1.1,
  /** Kurve (Radiant) ab der der Hund springt, und je weitere `curveStep` ein Punkt mehr. */
  minCurve: 0.45,
  curveStep: 0.35,
  maxPoints: 5,
  /** Hunde: Laufbereich, Tempo, Wartezeit an einer Stelle. */
  dogZ: [4.8, 9.6],
  dogX: 5.6,
  dogSpeed: 2.6,
  waitS: [2.2, 3.8],
  /** Würstchen: eins im Beutel, Nachschub, Lockweite, Liegezeit, Fresszeit. */
  sausageS: 7,
  smell: 3.4,
  sausageLiesS: 4,
  runSpeed: 5.5,
  eatS: 1.7,
} as const;

export interface Dog {
  readonly owner: Slot;
  x: number;
  z: number;
  goalX: number;
  goalZ: number;
  heading: number;
  moving: boolean;
  waitUntil: number;
  /** Frisst bis; solange fängt er nichts. */
  eatUntil: number;
  /** Zuletzt gesprungen (für die Anzeige). */
  leapAt: number;
  chasing: Sausage | null;
}

export interface Sausage {
  readonly id: number;
  readonly slot: Slot;
  readonly x: number;
  readonly z: number;
  readonly until: number;
}

export interface Disc {
  x: number;
  z: number;
  heading: number;
  /** Richtung beim Abwurf; der Unterschied dazu ist die Kurve. */
  readonly startHeading: number;
  readonly thrownAt: number;
}

export interface Player {
  readonly slot: Slot;
  readonly x: number;
  aim: number;
  stickX: number;
  disc: Disc | null;
  readyAt: number;
  sausageAt: number;
}

export type FrisbeeEvent =
  | { readonly type: 'throw' | 'lost'; readonly who: Player; readonly disc: Disc }
  | {
      readonly type: 'catch';
      readonly who: Player;
      readonly disc: Disc;
      readonly points: number;
    }
  | { readonly type: 'yawn'; readonly who: Player; readonly dog: Dog }
  | { readonly type: 'sausage'; readonly sausage: Sausage }
  | { readonly type: 'eat'; readonly dog: Dog; readonly sausage: Sausage };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'kunst', min: 2, text: (name, n) => `${name} wirft ${n} Traumkurven.` },
  { kind: 'top', stat: 'gelockt', min: 2, text: (name, n) => `${name} lockt ${n} Hunde weg.` },
  { kind: 'top', stat: 'gaehnt', min: 2, text: (name) => `Der Hund von ${name} gähnt nur noch.` },
];

/** Punkte für eine Kurve (Radiant), 0 = zu gerade. */
export function curvePoints(curve: number): number {
  const { curveStep, maxPoints, minCurve } = FRISBEE_RULES;
  if (curve < minCurve) return 0;
  return Math.min(maxPoints, 1 + Math.floor((curve - minCurve) / curveStep));
}

/** Ein Flugschritt der Scheibe mit Lenkung `steer` (−1 links … 1 rechts). */
export function flyDisc(disc: Disc, steer: number, dt: number): void {
  disc.heading += steer * FRISBEE_RULES.steer * dt;
  disc.x += Math.sin(disc.heading) * FRISBEE_RULES.speed * dt;
  disc.z += Math.cos(disc.heading) * FRISBEE_RULES.speed * dt;
}

export class FrisbeeLogic extends MatchRules<'kunst' | 'gelockt' | 'gaehnt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly players: Player[];
  readonly dogs: Dog[];
  sausages: Sausage[] = [];
  private serial = 0;
  private waitFor = 3;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.players = slots.map((slot, index) => {
      const x = ((index + 0.5) / slots.length - 0.5) * 11;
      return { slot, x, aim: 0, stickX: 0, disc: null, readyAt: 0, sausageAt: 2 };
    });
    this.dogs = this.players.map(({ slot, x }) => {
      const at = { x, z: 6.5, goalX: x, goalZ: 6.5, heading: Math.PI, moving: false };
      return { ...at, owner: slot, waitUntil: this.wait(), eatUntil: 0, leapAt: -9, chasing: null };
    });
  }

  player(slot: Slot): Player | undefined {
    return this.players.find((who) => who.slot === slot);
  }

  dog(slot: Slot): Dog | undefined {
    return this.dogs.find((dog) => dog.owner === slot);
  }

  isEating(dog: Dog): boolean {
    return this.clock.time < dog.eatUntil;
  }

  curveOf(disc: Disc): number {
    return Math.abs(disc.heading - disc.startHeading);
  }

  setStick(slot: Slot, x: number): null {
    const who = this.player(slot);
    if (who) who.stickX = x;
    return null;
  }

  /** A: werfen, im Flug ein Würstchen fallen lassen. */
  press(slot: Slot): FrisbeeEvent | null {
    const who = this.player(slot);
    const now = this.clock.time;
    if (!who || this.finished) return null;
    if (who.disc) {
      if (now < who.sausageAt || now < who.disc.thrownAt + 0.25) return null;
      who.sausageAt = now + FRISBEE_RULES.sausageS;
      const { x, z } = who.disc;
      const until = now + FRISBEE_RULES.sausageLiesS;
      const sausage = { id: this.serial++, slot, x, z: Math.max(2.5, z), until };
      this.sausages.push(sausage);
      return { type: 'sausage', sausage };
    }
    if (now < who.readyAt) return null;
    const disc = { x: who.x, z: 0.4, heading: who.aim, startHeading: who.aim, thrownAt: now };
    who.disc = disc;
    return { type: 'throw', who, disc };
  }

  step(dt: number): FrisbeeEvent[] {
    if (this.finished) return [];
    const events: FrisbeeEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    this.sausages = this.sausages.filter(({ until }) => now < until);
    for (const dog of this.dogs) this.runDog(dog, dt, now, events);
    for (const who of this.players) this.fly(who, dt, now, events);
    return events;
  }

  private fly(who: Player, dt: number, now: number, events: FrisbeeEvent[]): void {
    const R = FRISBEE_RULES;
    const { disc } = who;
    if (!disc) {
      const aim = who.aim + who.stickX * R.aimTurn * dt;
      who.aim = Math.max(-R.maxAngle, Math.min(R.maxAngle, aim));
      return;
    }
    flyDisc(disc, who.stickX, dt);
    const dog = this.dog(who.slot);
    const near = dog && Math.hypot(dog.x - disc.x, dog.z - disc.z) < R.catchR;
    if (near && !this.isEating(dog)) {
      const points = curvePoints(this.curveOf(disc));
      if (points > 0) {
        this.board.add(who.slot, points);
        if (points >= 4) this.tally.count(who.slot, 'kunst');
        dog.leapAt = now;
        events.push({ type: 'catch', who, disc, points });
      } else {
        this.tally.count(who.slot, 'gaehnt');
        events.push({ type: 'yawn', who, dog });
      }
    } else if (
      now < disc.thrownAt + R.flightS &&
      Math.abs(disc.x) < R.halfX + 1 &&
      disc.z < R.farZ + 1 &&
      disc.z > -0.5
    ) {
      return;
    } else {
      events.push({ type: 'lost', who, disc });
    }
    who.disc = null;
    who.aim = 0;
    who.readyAt = now + R.restS;
  }

  private runDog(dog: Dog, dt: number, now: number, events: FrisbeeEvent[]): void {
    const R = FRISBEE_RULES;
    dog.moving = false;
    if (this.isEating(dog)) return;
    if (dog.chasing && !this.sausages.includes(dog.chasing)) dog.chasing = null;
    dog.chasing ??=
      this.sausages.find(
        ({ slot, x, z }) => slot !== dog.owner && Math.hypot(x - dog.x, z - dog.z) < R.smell,
      ) ?? null;
    const bait = dog.chasing;
    if (bait) [dog.goalX, dog.goalZ] = [bait.x, bait.z];
    const [dx, dz] = [dog.goalX - dog.x, dog.goalZ - dog.z];
    const gap = Math.hypot(dx, dz);
    const pace = (bait ? R.runSpeed : R.dogSpeed) * dt;
    if (gap > pace) {
      dog.x += (dx / gap) * pace;
      dog.z += (dz / gap) * pace;
      dog.heading = Math.atan2(dx, dz);
      dog.moving = true;
      dog.waitUntil = now + this.waitFor;
      return;
    }
    if (bait) {
      this.sausages = this.sausages.filter((sausage) => sausage !== bait);
      dog.eatUntil = now + R.eatS;
      dog.chasing = null;
      this.tally.count(bait.slot, 'gelockt');
      events.push({ type: 'eat', dog, sausage: bait });
      return;
    }
    dog.heading = Math.PI;
    if (now < dog.waitUntil) return;
    const [near, far] = R.dogZ;
    dog.goalX = (this.rng.next() * 2 - 1) * R.dogX;
    dog.goalZ = near + this.rng.next() * (far - near);
    this.waitFor = this.wait();
  }

  private wait(): number {
    const [low, high] = FRISBEE_RULES.waitS;
    return low + this.rng.next() * (high - low);
  }
}
