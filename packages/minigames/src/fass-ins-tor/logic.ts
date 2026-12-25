/**
 * Logik von „Fass ins Tor“ (rein, MG-175): Ein liegendes Fass rollt nur quer zu seiner Achse. Wer an
 * einem Ende drückt, dreht es. Schieben kostet Schwung: frisch angelaufen ist es viel stärker als im
 * Stehen. Bei jeder Umdrehung kommt die Delle unten an und wirft das Fass ein Stück aus der Bahn.
 */
import {
  createWalker,
  isMoving,
  keepApart,
  otherSide,
  PairRules,
  setWalkerStick,
  stepWalker,
  strollRules,
  wrapAngle,
  type Crews,
  type HighlightRule,
  type Point,
  type Side,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BARREL_RULES = {
  halfX: 7.4,
  halfZ: 4.1,
  /** Bis hierhin rollt das Fass; dahinter ist überall Platz zum Drumherumlaufen. */
  goalX: 6.1,
  goalHalf: 1.75,
  limitZ: 2.9,
  half: 1.15,
  radius: 0.62,
  body: 0.42,
  walk: 4.8,
  /** Kraft je Person nach Größe der Seite, Ausrollen und Drehwiderstand (1/s). */
  push: [21, 50, 21],
  drag: 0.75,
  twist: 2.3,
  twistDrag: 3.2,
  /** Schwung: so schnell weg beim Schieben, so schnell zurück (1/s), Kraft ohne Schwung. */
  tire: 1.7,
  rest: 0.8,
  weak: 0.1,
  dent: 0.5,
  /** Das Feld ist eine flache Mulde: Sie zieht das Fass zur Mittellinie und richtet es aus. */
  valley: 2.6,
  align: 7,
  /** Tor am Anfang, im Mittelteil und gegen Ende. */
  goal: [3, 5, 7],
  /** Striche auf dem Weg zum Tor; jeder zählt von der Mitte aus neu. */
  marks: [2.4, 4.3],
  mark: 2,
  restS: 1.1,
} as const;

export interface Pusher extends WalkerState {
  readonly slot: Slot;
  readonly side: Side;
  /** Schwung 0 … 1. */
  drive: number;
  pushing: boolean;
}

export interface Barrel {
  x: number;
  z: number;
  /** Richtung der Achse (0 = entlang z). */
  angle: number;
  /** Tempo quer zur Achse und Drehung. */
  roll: number;
  spin: number;
  /** Gerollter Weg (für Drehung und Delle). */
  way: number;
}

export type BarrelEvent =
  | { readonly type: 'goal'; readonly side: Side; readonly at: Point }
  | { readonly type: 'mark'; readonly side: Side; readonly at: Point }
  | { readonly type: 'dent' | 'shove'; readonly at: Point }
  | { readonly type: 'kickoff' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'tor', min: 1, text: (name, n) => `${name} rollt ${n}× das Fass ins Tor.` },
  { kind: 'top', stat: 'anlauf', min: 8, text: (name, n) => `${name} rammt ${n}× mit Anlauf.` },
];

const TURN_WAY = Math.PI * 2 * BARREL_RULES.radius;

export class BarrelLogic extends PairRules<'tor' | 'anlauf'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pushers: readonly Pusher[];
  readonly barrel: Barrel = { x: 0, z: 0, angle: 0, roll: 0, spin: 0, way: 0 };
  restUntil = 0;
  private reached: [number, number] = [0, 0];
  private dentSide = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    this.pushers = slots.map((slot) => {
      const side = this.sideOf(slot);
      return { slot, side, drive: 1, pushing: false, ...createWalker(0, 0) };
    });
    this.kickoff();
  }

  /** Nach einem Tor liegt das Fass etwas näher am Ziel derer, die es kassiert haben. */
  private kickoff(x = 0): void {
    const angle = (this.rng.next() - 0.5) * 0.5;
    Object.assign(this.barrel, { x, z: 0, angle, roll: 0, spin: 0, way: TURN_WAY / 2 });
    this.reached = [0, 0];
    this.dentSide = this.rng.next() < 0.5 ? 1 : -1;
    for (const who of this.pushers) {
      const crew = this.crews[who.side];
      const scored = x !== 0 && who.side === (x > 0 ? 1 : 0);
      const back = scored ? 5 : 3.4;
      who.x = x + (who.side === 0 ? -back : back);
      who.z = crew.length > 1 ? (crew.indexOf(who.slot) === 0 ? 0.9 : -0.9) : 0;
      who.heading = who.side === 0 ? Math.PI / 2 : -Math.PI / 2;
      who.drive = 1;
    }
  }

  pusher(slot: Slot): Pusher | undefined {
    return this.pushers.find((who) => who.slot === slot);
  }

  /** So viel zählt ein Tor gerade. */
  get worth(): number {
    const { goal } = BARREL_RULES;
    return goal[Math.min(2, Math.floor(this.clock.progress * 3))] ?? goal[0];
  }

  get resting(): boolean {
    return this.clock.time < this.restUntil;
  }

  setStick(slot: Slot, x: number, y: number): null {
    this.stir(slot, Math.hypot(x, y) > 0.1);
    const who = this.pusher(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  step(dt: number): BarrelEvent[] {
    if (this.finished) return [];
    const R = BARREL_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BarrelEvent[] = [];
    const yard = { kind: 'rect', halfX: R.halfX - 0.4, halfZ: R.halfZ - 0.4 } as const;
    if (this.restUntil > 0) {
      if (this.resting) return events;
      this.restUntil = 0;
      this.kickoff(this.barrel.x > 0 ? -2.2 : 2.2);
      return [{ type: 'kickoff' }];
    }
    for (const who of this.pushers) stepWalker(who, dt, now, strollRules(R.walk), yard);
    keepApart(this.pushers, R.body, yard);
    let [force, torque] = [0, 0];
    for (const who of this.pushers) {
      const press = this.touch(who, dt, events);
      force += press.force;
      torque += press.torque;
    }
    this.rollOn(force, torque, dt, events);
    return events;
  }

  /** Figur aus dem Fass schieben; drückt sie dagegen, wirkt ihre Kraft quer zur Achse. */
  private touch(who: Pusher, dt: number, events: BarrelEvent[]) {
    const R = BARREL_RULES;
    const { barrel } = this;
    const [sin, cos] = [Math.sin(barrel.angle), Math.cos(barrel.angle)];
    const [dx, dz] = [who.x - barrel.x, who.z - barrel.z];
    // Längs der Achse und quer dazu (positiv = Rollrichtung).
    const along = dx * sin + dz * cos;
    const across = dx * cos - dz * sin;
    const [gapA, gapB] = [R.half + R.body - Math.abs(along), R.radius + R.body - Math.abs(across)];
    const still = { force: 0, torque: 0 };
    const was = who.pushing;
    who.pushing = false;
    if (gapA <= 0 || gapB <= 0) {
      who.drive = Math.min(1, who.drive + R.rest * dt);
      return still;
    }
    const [sa, sb] = [Math.sign(along) || 1, Math.sign(across) || 1];
    if (gapA < gapB) {
      who.x += sin * sa * gapA;
      who.z += cos * sa * gapA;
      return still;
    }
    who.x += cos * sb * gapB;
    who.z -= sin * sb * gapB;
    const press = -(who.stickX * cos - who.stickY * sin) * sb;
    if (press <= 0.15) return still;
    who.pushing = true;
    if (!was && who.drive > 0.85) {
      this.tally.count(who.slot, 'anlauf');
      events.push({ type: 'shove', at: { x: who.x, z: who.z } });
    }
    // Ist die andere Person eingenickt, packt man stärker an.
    const lonely = this.hands(who.side).length < this.crews[who.side].length;
    const strength = R.weak + (1 - R.weak) * who.drive;
    who.drive = Math.max(0, who.drive - R.tire * dt);
    const force = -sb * press * strength * (lonely ? R.push[1] : this.bySize(who.side, R.push));
    return { force, torque: (force * along) / R.half };
  }

  private rollOn(force: number, torque: number, dt: number, events: BarrelEvent[]): void {
    const R = BARREL_RULES;
    const { barrel } = this;
    const slope = barrel.z * Math.sin(barrel.angle) * R.valley;
    barrel.roll += (force + slope) * dt;
    barrel.spin -= (torque * R.twist * 0.35 + Math.sin(barrel.angle * 2) * R.align * 0.5) * dt;
    barrel.roll *= Math.exp(-R.drag * dt);
    barrel.spin *= Math.exp(-R.twistDrag * dt);
    const turns = Math.floor(barrel.way / TURN_WAY);
    barrel.way += barrel.roll * dt;
    if (Math.floor(barrel.way / TURN_WAY) !== turns) {
      // Die Delle ist unten: Das Fass kippt abwechselnd zur einen und zur anderen Seite weg.
      this.dentSide = -this.dentSide;
      barrel.spin += this.dentSide * R.dent * (0.7 + this.rng.next() * 0.6) * R.twistDrag;
      events.push({ type: 'dent', at: { x: barrel.x, z: barrel.z } });
    }
    barrel.angle = wrapAngle(barrel.angle + barrel.spin * dt);
    barrel.x += Math.cos(barrel.angle) * barrel.roll * dt;
    barrel.z -= Math.sin(barrel.angle) * barrel.roll * dt;
    const at = { x: barrel.x, z: barrel.z };
    const side: Side = barrel.x > 0 ? 0 : 1;
    const far = Math.abs(barrel.x);
    this.reached[otherSide(side)] = 0;
    const next = R.marks[this.reached[side]];
    if (next !== undefined && far >= next) {
      this.reached[side]++;
      this.credit(side, R.mark);
      events.push({ type: 'mark', side, at });
    }
    if (far >= R.goalX && Math.abs(barrel.z) <= R.goalHalf) {
      this.credit(side, this.worth);
      for (const slot of this.hands(side)) this.tally.count(slot, 'tor');
      this.restUntil = this.clock.time + R.restS;
      events.push({ type: 'goal', side, at });
      return;
    }
    if (far > R.goalX) {
      barrel.x = Math.sign(barrel.x) * R.goalX;
      barrel.roll *= 0.5;
    }
    if (Math.abs(barrel.z) > R.limitZ) {
      barrel.z = Math.sign(barrel.z) * R.limitZ;
      barrel.roll *= 0.5;
    }
  }

  /** Tor, in das eine Seite schieben muss. */
  goalOf(side: Side): Point {
    return { x: side === 0 ? BARREL_RULES.goalX : -BARREL_RULES.goalX, z: 0 };
  }

  rivals(side: Side): readonly Pusher[] {
    return this.pushers.filter((who) => who.side === otherSide(side));
  }

  moves(who: Pusher): boolean {
    return isMoving(who);
  }
}
