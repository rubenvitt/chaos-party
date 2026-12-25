/**
 * Logik von Schafe ins Gatter (rein, MG-185): Schafe fliehen vor der nächsten Person. Wer langsam
 * geht, schiebt sie ruhig vor sich her; wer rennt, erschreckt sie von weitem, und sie laufen kreuz
 * und quer. Durchs Tor zählt ein Schaf für alle, die Punkte bekommt, wer es am weitesten in
 * Richtung Tor getrieben hat. Rennt jemand am Gatter vorbei, hüpft ein Schaf wieder hinaus.
 * Schwarze Schafe sind neugierig: Sie laufen Leuten hinterher, die langsam gehen.
 */
import {
  bestOf,
  clampToRect,
  CoopRules,
  createWalker,
  distance,
  keepApart,
  setWalkerStick,
  stepWalker,
  strollRules,
  type HighlightRule,
  type Point,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const FLOCK_RULES = {
  halfX: 8,
  halfZ: 4.6,
  body: 0.42,
  walk: 5.6,
  /** Ab diesem Stickausschlag rennt man. */
  runFrom: 0.8,
  /** Tor am rechten Rand, dahinter das Gatter. */
  gateX: 6.2,
  gateZ: 1.8,
  /** Fluchtabstand und Fluchttempo vor Gehenden und Rennenden. */
  calm: { radius: 2.2, speed: 4.2, jitter: 0.2 },
  scared: { radius: 3, speed: 5, jitter: 1.1 },
  sheepR: 0.45,
  graze: 0.35,
  flock: [6, 8, 10],
  blackEvery: 6,
  /** Neugierde der schwarzen Schafe: Sichtweite, Abstand und Tempo. */
  curious: { sight: 4, keep: 1.1, speed: 2.6 },
  points: 3,
  help: 1,
  black: 6,
  /** So weit (m) muss man ein Schaf getrieben haben, damit es als Hilfe zählt. */
  helpM: 1.5,
  /** Rennen in dieser Nähe zum Tor scheucht Schafe hinaus, höchstens so oft (s). */
  spookR: 2.4,
  spookS: 1.1,
} as const;

export interface Sheep extends Point {
  readonly id: number;
  readonly black: boolean;
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  /** Meter Richtung Tor je Person. */
  readonly driven: Map<Slot, number>;
  scaredUntil: number;
}

export interface Shepherd extends WalkerState {
  readonly slot: Slot;
}

export type FlockEvent =
  | { readonly type: 'home'; readonly sheep: Sheep; readonly by: Slot | null }
  | { readonly type: 'spook'; readonly who: Shepherd }
  | { readonly type: 'scare'; readonly sheep: Sheep };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'schwarz', min: 1, text: (name) => `${name} lockt das schwarze Schaf an.` },
  { kind: 'top', stat: 'heim', min: 3, text: (name, n) => `${name} bringt ${n} Schafe heim.` },
  {
    kind: 'top',
    stat: 'raus',
    min: 2,
    text: (name, n) => `${name} scheucht ${n} Schafe wieder raus.`,
  },
];

export class FlockLogic extends CoopRules<'heim' | 'schwarz' | 'raus'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Im Gatter';
  protected readonly goals = [
    [3, 5, 8],
    [3, 6, 10],
    [5, 9, 13],
  ] as const;
  readonly shepherds: readonly Shepherd[];
  readonly sheep: Sheep[] = [];
  /** Schafe im Gatter. */
  penned = 0;
  private spookAt = 0;
  private nextId = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.shepherds = slots.map((slot, n) => ({
      slot,
      ...createWalker(-6.8, (n - (slots.length - 1) / 2) * 1.8, Math.PI / 2),
    }));
    for (let n = 0; n < this.perCrew(FLOCK_RULES.flock); n++) this.graze(-4.5 + rng.next() * 5);
  }

  get shared(): number {
    return this.penned;
  }

  shepherd(slot: Slot): Shepherd | undefined {
    return this.shepherds.find((who) => who.slot === slot);
  }

  runs(who: Shepherd): boolean {
    return Math.hypot(who.stickX, who.stickY) >= FLOCK_RULES.runFrom;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.shepherd(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  step(dt: number): FlockEvent[] {
    if (this.finished) return [];
    const R = FLOCK_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: FlockEvent[] = [];
    const field = { kind: 'rect', halfX: R.halfX - 0.4, halfZ: R.halfZ - 0.4 } as const;
    for (const who of this.shepherds) {
      stepWalker(who, dt, now, strollRules(R.walk), field);
      // Ins Gatter darf niemand.
      who.x = Math.min(who.x, R.gateX - 0.3);
    }
    keepApart(this.shepherds, R.body, field);
    for (const sheep of [...this.sheep]) this.trot(sheep, dt, now, events);
    this.crowd();
    const loud = this.shepherds.find(
      (who) => this.runs(who) && distance(who, { x: R.gateX, z: 0 }) < R.spookR,
    );
    if (loud && this.penned > 0 && now >= this.spookAt) {
      this.spookAt = now + R.spookS;
      this.penned--;
      this.tally.count(loud.slot, 'raus');
      const sheep = this.graze(R.gateX - 0.8, loud.z > 0 ? -1.2 : 1.2, false);
      Object.assign(sheep, { vx: -4, vz: loud.z > 0 ? -2 : 2, scaredUntil: now + 1.2 });
      events.push({ type: 'spook', who: loud });
    }
    return events;
  }

  private trot(sheep: Sheep, dt: number, now: number, events: FlockEvent[]): void {
    const R = FLOCK_RULES;
    const near = bestOf(this.shepherds, (who) => -distance(who, sheep));
    const gap = near ? distance(near, sheep) : 99;
    const running = near !== undefined && this.runs(near);
    const mood = running ? R.scared : R.calm;
    let [wx, wz] = [0, 0];
    let driver: Slot | null = null;
    if (near && sheep.black && !running && gap < R.curious.sight) {
      if (gap > R.curious.keep) {
        const pull = R.curious.speed / gap;
        [wx, wz] = [(near.x - sheep.x) * pull, (near.z - sheep.z) * pull];
      }
      driver = near.slot;
      // Am Tor geht es von selbst hinein, folgen kann ihm dort niemand.
      if (sheep.x > R.gateX - 1.9 && Math.abs(sheep.z) < R.gateZ + 0.8)
        [wx, wz] = [R.curious.speed, -sheep.z * 2];
    } else if (near && gap < mood.radius) {
      if (running && now >= sheep.scaredUntil) {
        sheep.scaredUntil = now + 0.8;
        events.push({ type: 'scare', sheep });
      }
      const push = (mood.speed * (1.25 - gap / mood.radius)) / (gap || 1);
      const sway = Math.sin(now * 5 + sheep.id * 2.1) * mood.jitter;
      const [dx, dz] = [(sheep.x - near.x) * push, (sheep.z - near.z) * push];
      [wx, wz] = [dx - dz * sway, dz + dx * sway];
      // Wer Schafe nur jagt, bekommt sie nicht gutgeschrieben.
      if (!running) driver = near.slot;
      // Nah am Tor zieht es ein ruhiges Schaf zur Öffnung.
      if (!running && sheep.x > R.gateX - 2.6 && dx > 0) wz -= sheep.z * 1.2;
    } else if (now >= sheep.scaredUntil) {
      const drift = sheep.id * 1.7 + now * 0.4;
      // Am Zaun frisst niemand gern: von dort zieht es sie zurück auf die Wiese.
      const edge = Math.max(0, -5 - sheep.x);
      [wx, wz] = [Math.cos(drift) * R.graze + edge, Math.sin(drift * 1.3) * R.graze];
    } else [wx, wz] = [sheep.vx, sheep.vz];
    const ease = Math.min(1, dt * 7);
    sheep.vx += (wx - sheep.vx) * ease;
    sheep.vz += (wz - sheep.vz) * ease;
    if (Math.hypot(sheep.vx, sheep.vz) > 0.2) sheep.heading = Math.atan2(sheep.vx, sheep.vz);
    const before = sheep.x;
    const next = clampToRect(
      sheep.x + sheep.vx * dt,
      sheep.z + sheep.vz * dt,
      R.halfX - 0.5,
      R.halfZ - 0.5,
    );
    const open = Math.abs(next.z) < R.gateZ;
    sheep.x = open ? next.x : Math.min(next.x, R.gateX - 0.4);
    sheep.z = next.z;
    const ahead = sheep.x - before;
    if (driver !== null && ahead > 0)
      sheep.driven.set(driver, (sheep.driven.get(driver) ?? 0) + ahead);
    if (sheep.x > R.gateX + 0.3) this.home(sheep, events);
  }

  private home(sheep: Sheep, events: FlockEvent[]): void {
    const R = FLOCK_RULES;
    this.sheep.splice(this.sheep.indexOf(sheep), 1);
    this.penned++;
    const [top] = [...sheep.driven].sort((a, b) => b[1] - a[1]);
    for (const [slot, way] of sheep.driven) {
      if (slot === top?.[0]) this.board.add(slot, sheep.black ? R.black : R.points);
      else if (way >= R.helpM) this.board.add(slot, R.help);
    }
    if (top) this.tally.count(top[0], sheep.black ? 'schwarz' : 'heim');
    events.push({ type: 'home', sheep, by: top?.[0] ?? null });
    if (this.clock.fitsBeforeEnd(3)) this.graze(-5 + this.rng.next() * 3);
  }

  /** Neues Schaf auf der Wiese. */
  private graze(x: number, z?: number, mayBlack = true): Sheep {
    const R = FLOCK_RULES;
    const id = this.nextId++;
    const at = { x, z: z ?? (this.rng.next() * 2 - 1) * (R.halfZ - 1) };
    const sheep: Sheep = {
      ...{ id, ...at, black: mayBlack && id % R.blackEvery === R.blackEvery - 2 },
      ...{ heading: Math.PI / 2, vx: 0, vz: 0, driven: new Map(), scaredUntil: 0 },
    };
    this.sheep.push(sheep);
    return sheep;
  }

  /** Schafe stehen nicht ineinander. */
  private crowd(): void {
    const wide = FLOCK_RULES.sheepR * 2;
    for (const [n, a] of this.sheep.entries()) {
      for (const b of this.sheep.slice(n + 1)) {
        if (Math.abs(a.x - b.x) >= wide || Math.abs(a.z - b.z) >= wide) continue;
        const gap = distance(a, b);
        if (gap >= wide || gap < 1e-6) continue;
        const push = (wide - gap) / 2 / gap;
        const [dx, dz] = [(b.x - a.x) * push, (b.z - a.z) * push];
        a.x -= dx;
        a.z -= dz;
        b.x += dx;
        b.z += dz;
      }
    }
  }
}
