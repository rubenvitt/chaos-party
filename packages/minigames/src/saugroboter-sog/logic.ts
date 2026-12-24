/**
 * Logik von Saugroboter-Sog (rein, MG-018): Der Roboter fährt durchs Zimmer und saugt. Der Sog
 * wächst zur Mitte hin, Murmeln rollen hinein, Figuren müssen dagegen anlaufen. Je mehr er frisst,
 * desto voller wird er; satt brummt er kurz und pustet dann alles samt den gefressenen Murmeln
 * wieder heraus. Kräfte sind selbst gerechnet (ein Zugpunkt), darum ohne Havok.
 */
import {
  MatchRules,
  Spawner,
  clampToBounds,
  createWalker,
  isMoving,
  nearestWithin,
  polar,
  resolveBumps,
  setWalkerStick,
  type Bounds,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SAUG_RULES = {
  halfX: 7,
  halfZ: 4.5,
  speed: 4.4,
  robotSpeed: 1.3,
  /** Reichweite und stärkster Sog (m/s) für Figuren; am Maul stärker als das Lauftempo. */
  range: 6.5,
  pull: 5.4,
  marblePull: 3.4,
  finaleFactor: 1.2,
  mouth: 1.05,
  /** Satt nach so vielen Murmeln (Figuren zählen drei) oder spätestens nach `hungryS`. */
  full: 8,
  hungryS: 8,
  warnS: 1,
  blowS: 2.2,
  blow: 6.2,
  spitSpeed: 7,
  collectRadius: 0.7,
  goldChance: 0.15,
  goldPoints: 3,
  suckedPoints: 3,
  suckedS: 1.4,
  maxMarbles: 26,
  finaleS: 9,
} as const;

const DROPS = { firstS: 0.1, everyS: 0.42, finaleEveryS: 0.3, warnS: 0 } as const;
const ROOM: Bounds = { kind: 'rect', halfX: SAUG_RULES.halfX, halfZ: SAUG_RULES.halfZ };
const BUMP = { bodyRadius: 0.42, knockback: 0, stunS: 0 };

export interface Sweeper extends WalkerState {
  readonly slot: Slot;
  outUntil: number;
}

export interface Marble {
  readonly id: number;
  readonly gold: boolean;
  readonly bornAt: number;
  x: number;
  z: number;
  /** Eigener Schwung nach dem Ausspucken (klingt ab). */
  vx: number;
  vz: number;
}

export interface Robot {
  x: number;
  z: number;
  heading: number;
  mode: 'suck' | 'warn' | 'blow';
  modeEnd: number;
  /** Mageninhalt und ob Gold darunter ist. */
  eaten: boolean[];
  load: number;
}

export type SaugEvent =
  | { readonly type: 'drop' | 'warn' | 'blow' | 'suck' | 'finale' }
  | { readonly type: 'eaten'; readonly marble: Marble }
  | { readonly type: 'collect'; readonly marble: Marble; readonly who: Sweeper }
  | { readonly type: 'sucked' | 'spat'; readonly who: Sweeper };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gold', min: 2, text: (name, n) => `${name} rettet ${n} Goldmurmeln.` },
  { kind: 'top', stat: 'gesaugt', min: 2, text: (name, n) => `${name} wird ${n}× eingesaugt.` },
  { kind: 'top', stat: 'murmel', min: 10, text: (name, n) => `${name} rettet ${n} Murmeln.` },
];

/** Stärke 0–1 des Sogs im Abstand `d` (1 am Maul, 0 am Ende der Reichweite). */
export function suction(d: number): number {
  const p = Math.max(0, Math.min(1, 1 - (d - SAUG_RULES.mouth) / SAUG_RULES.range));
  return p * p;
}

export class SaugLogic extends MatchRules<'gold' | 'gesaugt' | 'murmel'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly sweepers: Sweeper[];
  readonly marbles: Marble[] = [];
  readonly robot: Robot;
  private readonly spawner = new Spawner(DROPS);
  private nextId = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, SAUG_RULES.finaleS);
    const heading = rng.next() * Math.PI * 2;
    const modeEnd = SAUG_RULES.hungryS;
    this.robot = { x: 0, z: 0, heading, mode: 'suck', modeEnd, eaten: [], load: 0 };
    this.sweepers = slots.map((slot, index) => {
      const at = polar(((index + 0.5) / slots.length) * Math.PI * 2, 4);
      return { slot, ...createWalker(at.x, at.z), outUntil: 0 };
    });
  }

  sweeper(slot: Slot): Sweeper | undefined {
    return this.sweepers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const who = this.sweeper(slot);
    if (who) setWalkerStick(who, x, y);
  }

  isOut(who: Sweeper): boolean {
    return this.clock.time < who.outUntil;
  }

  /** Luftzug an `at` (m/s) für Figuren (`strength` = Sog am Maul). */
  wind(at: Point, strength: number = SAUG_RULES.pull): Point {
    const { robot } = this;
    if (robot.mode === 'warn') return { x: 0, z: 0 };
    const [dx, dz] = [robot.x - at.x, robot.z - at.z];
    const d = Math.max(0.05, Math.hypot(dx, dz));
    const boost = this.clock.finale ? SAUG_RULES.finaleFactor : 1;
    const force = suction(d) * boost * (robot.mode === 'suck' ? strength : -SAUG_RULES.blow);
    return { x: (dx / d) * force, z: (dz / d) * force };
  }

  step(dt: number): SaugEvent[] {
    if (this.finished) return [];
    const { clock } = this;
    const events: SaugEvent[] = [];
    if (clock.tick(dt).finaleStarted) events.push({ type: 'finale' });
    const now = clock.time;
    for (let n = this.spawner.poll(now, clock.finale, clock.limitS); n > 0; n--) this.drop(now);
    this.drive(now, dt, events);
    const active = this.sweepers.filter((who) => this.walk(who, now, dt, events));
    resolveBumps(active, now, BUMP, ROOM);
    for (const marble of [...this.marbles]) this.roll(marble, active, dt, events);
    return events;
  }

  private drop(now: number): void {
    const { rng, robot } = this;
    if (this.marbles.length >= SAUG_RULES.maxMarbles) return;
    let at = { x: 0, z: 0 };
    // Weit weg vom Roboter, damit sie erst durchs Zimmer rollen.
    for (let tries = 0; tries < 6; tries++) {
      at = {
        x: (rng.next() * 2 - 1) * (SAUG_RULES.halfX - 0.3),
        z: (rng.next() * 2 - 1) * (SAUG_RULES.halfZ - 0.3),
      };
      if (Math.hypot(at.x - robot.x, at.z - robot.z) > 3.5) break;
    }
    const gold = rng.next() < SAUG_RULES.goldChance;
    this.marbles.push({ id: this.nextId++, gold, bornAt: now, ...at, vx: 0, vz: 0 });
  }

  private drive(now: number, dt: number, events: SaugEvent[]): void {
    const { robot } = this;
    const { robotSpeed, halfX, halfZ, full, warnS, blowS, hungryS } = SAUG_RULES;
    const pace = robot.mode === 'suck' ? robotSpeed : 0;
    let [dx, dz] = [Math.cos(robot.heading), Math.sin(robot.heading)];
    if (Math.abs(robot.x + dx * pace * dt) > halfX - 2) dx = -dx;
    if (Math.abs(robot.z + dz * pace * dt) > halfZ - 1.6) dz = -dz;
    robot.heading = Math.atan2(dz, dx);
    robot.x += dx * pace * dt;
    robot.z += dz * pace * dt;
    if (robot.mode === 'suck' && (robot.load >= full || now >= robot.modeEnd)) {
      Object.assign(robot, { mode: 'warn', modeEnd: now + warnS });
      events.push({ type: 'warn' });
    } else if (robot.mode === 'warn' && now >= robot.modeEnd) {
      Object.assign(robot, { mode: 'blow', modeEnd: now + blowS });
      this.spit(now);
      events.push({ type: 'blow' });
    } else if (robot.mode === 'blow' && now >= robot.modeEnd) {
      Object.assign(robot, { mode: 'suck', modeEnd: now + hungryS, load: 0 });
      events.push({ type: 'suck' });
    }
  }

  /** Alles, was er gefressen hat, fliegt ringsum wieder heraus. */
  private spit(now: number): void {
    const { robot, rng } = this;
    const turn = rng.next() * Math.PI * 2;
    for (const [n, gold] of robot.eaten.entries()) {
      const angle = turn + (n / robot.eaten.length) * Math.PI * 2;
      const speed = SAUG_RULES.spitSpeed * (0.5 + rng.next() * 0.5);
      const { x, z } = polar(angle, 1.2);
      const v = polar(angle, speed);
      const at = { x: robot.x + x, z: robot.z + z, vx: v.x, vz: v.z };
      this.marbles.push({ id: this.nextId++, gold, bornAt: now, ...at });
    }
    robot.eaten = [];
  }

  /** Bewegt eine Figur; `false`, wenn sie gerade im Roboter steckt. */
  private walk(who: Sweeper, now: number, dt: number, events: SaugEvent[]): boolean {
    const { robot } = this;
    const { speed, mouth, suckedS, suckedPoints } = SAUG_RULES;
    if (now < who.outUntil) return false;
    if (who.outUntil > 0) {
      // Ausgespuckt: Richtung Zimmermitte, mit Abstand zum Maul.
      const angle = Math.atan2(-robot.z, -robot.x || 0.01);
      const at = polar(angle, mouth + 2.4);
      Object.assign(who, clampToBounds(robot.x + at.x, robot.z + at.z, ROOM), { outUntil: 0 });
      events.push({ type: 'spat', who });
    }
    const wind = this.wind(who);
    const x = who.x + (who.stickX * speed + wind.x) * dt;
    const z = who.z + (who.stickY * speed + wind.z) * dt;
    Object.assign(who, clampToBounds(x, z, ROOM));
    if (isMoving(who)) who.heading = Math.atan2(who.stickX, who.stickY);
    const gap = Math.hypot(robot.x - who.x, robot.z - who.z);
    if (gap >= mouth) return true;
    if (robot.mode !== 'suck') {
      // Beim Brummen und Pusten ist das Maul zu: nur ein Hindernis.
      const out = mouth / Math.max(0.05, gap);
      who.x = robot.x + (who.x - robot.x) * out;
      who.z = robot.z + (who.z - robot.z) * out;
      return true;
    }
    who.outUntil = now + suckedS;
    robot.load += 3;
    this.board.add(who.slot, -suckedPoints);
    this.tally.count(who.slot, 'gesaugt');
    events.push({ type: 'sucked', who });
    return false;
  }

  private roll(m: Marble, active: readonly Sweeper[], dt: number, events: SaugEvent[]): void {
    const { robot } = this;
    const { marblePull, mouth, collectRadius, goldPoints } = SAUG_RULES;
    const wind = robot.mode === 'suck' ? this.wind(m, marblePull) : { x: 0, z: 0 };
    const drag = Math.exp(-1.6 * dt);
    m.vx *= drag;
    m.vz *= drag;
    Object.assign(m, clampToBounds(m.x + (m.vx + wind.x) * dt, m.z + (m.vz + wind.z) * dt, ROOM));
    const who = nearestWithin(active, m, collectRadius);
    if (who) {
      this.board.add(who.slot, m.gold ? goldPoints : 1);
      this.tally.count(who.slot, m.gold ? 'gold' : 'murmel');
      events.push({ type: 'collect', marble: m, who });
    } else if (robot.mode === 'suck' && Math.hypot(m.x - robot.x, m.z - robot.z) < mouth) {
      robot.eaten.push(m.gold);
      robot.load++;
      events.push({ type: 'eaten', marble: m });
    } else return;
    this.marbles.splice(this.marbles.indexOf(m), 1);
  }
}
