/**
 * Logik vom Kissen-Fußball (rein, MG-177): A schießt das Riesenkissen. Im eigenen Torraum hält man es
 * mit A fest und wirft es beim Loslassen weit weg. Beim Festhalten verliert es Federn, wird leichter
 * und fliegt weiter. Ist es leer, bekommt die andere Seite einen Punkt und ein frisches Kissen kommt.
 */
import {
  aheadOf,
  createWalker,
  distance,
  isMoving,
  keepApart,
  otherSide,
  PairRules,
  setWalkerStick,
  stepWalker,
  strollRules,
  type Crews,
  type HighlightRule,
  type Point,
  type Puck,
  type Side,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PILLOW_RULES = {
  halfX: 6.4,
  halfZ: 3.7,
  goalHalf: 2.1,
  /** Torraum: so weit vom Tor darf man festhalten. */
  boxX: 1.9,
  boxZ: 2.3,
  body: 0.42,
  walk: [4.8, 6.2, 4.7],
  radius: 0.75,
  reach: [1.45, 1.75, 1.45],
  /** Tempo eines Schusses mit vollem und leerem Kissen, Ausrollen (1/s). */
  kick: [12, 17],
  toss: 1.25,
  drag: [1.1, 0.8],
  /** Sanftes Schieben beim Dagegenlaufen. */
  nudge: 3.4,
  coolS: 0.75,
  bounce: 0.6,
  /** Federn: Verlust je s Festhalten und je Schuss. */
  holdLoss: 0.3,
  kickLoss: 0.025,
  goal: [3, 7, 3],
  burst: 2,
  save: [1, 2, 1],
  saveSpeed: 2.5,
  restS: 1.1,
} as const;

export interface Kicker extends WalkerState {
  readonly slot: Slot;
  readonly side: Side;
  kickAt: number;
}

export interface Pillow extends Puck {
  /** 1 = prall, 0 = leer. */
  feathers: number;
  keeper: Slot | null;
  spin: number;
}

export type PillowEvent =
  | { readonly type: 'kick' | 'save' | 'toss' | 'miss'; readonly who: Kicker }
  | { readonly type: 'goal' | 'burst'; readonly side: Side; readonly at: Point }
  | { readonly type: 'wall' | 'kickoff'; readonly at: Point };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'tor',
    text: (name, n) => `${name} schießt ${n === 1 ? 'ein Tor' : `${n} Tore`}.`,
  },
  {
    kind: 'top',
    stat: 'gehalten',
    min: 2,
    text: (name, n) => `${name} knuddelt das Kissen ${n}×.`,
  },
  { kind: 'top', stat: 'federn', text: (name) => `${name} sitzt in einem Berg aus Federn.` },
];

export class PillowLogic extends PairRules<'tor' | 'gehalten' | 'federn'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly kickers: readonly Kicker[];
  readonly pillow: Pillow = { x: 0, z: 0, vx: 0, vz: 0, feathers: 1, keeper: null, spin: 0 };
  restUntil = 0;
  private lastKick: Slot | null = null;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    this.kickers = slots.map((slot) => {
      const side = this.sideOf(slot);
      return { slot, side, kickAt: -9, ...createWalker(0, 0) };
    });
    this.kickoff();
  }

  /** Anstoß; nach einem Tor liegt das Kissen näher bei denen, die es kassiert haben. */
  private kickoff(x = 0): void {
    const z = (this.rng.next() * 2 - 1) * 1.6;
    Object.assign(this.pillow, { x, z, vx: 0, vz: 0, feathers: 1, keeper: null });
    this.lastKick = null;
    for (const who of this.kickers) {
      const crew = this.crews[who.side];
      const first = crew.indexOf(who.slot) === 0;
      const out = crew.length > 1 ? (first ? 2.4 : 5.2) : 3.4;
      who.x = who.side === 0 ? -out : out;
      who.z = 0;
      who.heading = who.side === 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  }

  kicker(slot: Slot): Kicker | undefined {
    return this.kickers.find((who) => who.slot === slot);
  }

  get resting(): boolean {
    return this.clock.time < this.restUntil;
  }

  /** Eigenes Tor einer Seite. */
  goalOf(side: Side): Point {
    return { x: side === 0 ? -PILLOW_RULES.halfX : PILLOW_RULES.halfX, z: 0 };
  }

  inBox(at: Point, side: Side): boolean {
    const R = PILLOW_RULES;
    return Math.abs(at.x - this.goalOf(side).x) < R.boxX && Math.abs(at.z) < R.boxZ;
  }

  setStick(slot: Slot, x: number, y: number): null {
    this.stir(slot, Math.hypot(x, y) > 0.1);
    const who = this.kicker(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  press(slot: Slot): PillowEvent | null {
    const R = PILLOW_RULES;
    const { pillow } = this;
    const who = this.kicker(slot);
    const now = this.clock.time;
    if (!who || now < who.kickAt + R.coolS || pillow.keeper !== null) return null;
    this.stir(slot, isMoving(who));
    who.kickAt = now;
    if (this.resting || distance(who, pillow) > this.bySize(who.side, R.reach))
      return { type: 'miss', who };
    if (this.inBox(who, who.side)) {
      // Eine echte Parade: Das Kissen kam schnell angeflogen.
      if (Math.hypot(pillow.vx, pillow.vz) > R.saveSpeed) {
        this.board.add(slot, this.bySize(who.side, R.save));
      }
      pillow.keeper = slot;
      Object.assign(pillow, { vx: 0, vz: 0 });
      this.tally.count(slot, 'gehalten');
      return { type: 'save', who };
    }
    this.shoot(who, 1);
    return { type: 'kick', who };
  }

  release(slot: Slot): PillowEvent | null {
    const who = this.kicker(slot);
    if (!who || this.pillow.keeper !== slot) return null;
    this.pillow.keeper = null;
    who.kickAt = this.clock.time;
    this.shoot(who, PILLOW_RULES.toss);
    return { type: 'toss', who };
  }

  /** Schuss in Stickrichtung, sonst vom Fuß weg. */
  private shoot(who: Kicker, power: number): void {
    const R = PILLOW_RULES;
    const { pillow } = this;
    const away = { x: pillow.x - who.x, z: pillow.z - who.z };
    const far = Math.hypot(away.x, away.z) || 1;
    const moving = isMoving(who);
    const dx = moving ? who.stickX * 0.75 + (away.x / far) * 0.25 : away.x / far;
    const dz = moving ? who.stickY * 0.75 + (away.z / far) * 0.25 : away.z / far;
    const length = Math.hypot(dx, dz) || 1;
    const speed = (R.kick[1] + (R.kick[0] - R.kick[1]) * pillow.feathers) * power;
    pillow.vx = (dx / length) * speed;
    pillow.vz = (dz / length) * speed;
    pillow.feathers = Math.max(0.02, pillow.feathers - R.kickLoss);
    this.lastKick = who.slot;
  }

  step(dt: number): PillowEvent[] {
    if (this.finished) return [];
    const R = PILLOW_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const { pillow } = this;
    if (this.restUntil > 0) {
      if (this.resting) return [];
      this.restUntil = 0;
      this.kickoff(pillow.x > 0 ? 1.1 : -1.1);
      return [{ type: 'kickoff', at: pillow }];
    }
    const field = { kind: 'rect', halfX: R.halfX - 0.4, halfZ: R.halfZ - 0.4 } as const;
    for (const who of this.kickers) {
      const slow = pillow.keeper === who.slot ? 0.45 : 1;
      stepWalker(who, dt, now, strollRules(this.bySize(who.side, R.walk) * slow), field);
    }
    keepApart(this.kickers, R.body, field);
    if (pillow.keeper !== null) return this.hug(pillow.keeper, dt);
    const events: PillowEvent[] = [];
    for (const who of this.kickers) this.nudge(who, dt);
    const drag = R.drag[1] + (R.drag[0] - R.drag[1]) * pillow.feathers;
    pillow.vx *= Math.exp(-drag * dt);
    pillow.vz *= Math.exp(-drag * dt);
    pillow.x += pillow.vx * dt;
    pillow.z += pillow.vz * dt;
    pillow.spin += pillow.vx * dt;
    this.walls(events);
    return events;
  }

  private hug(slot: Slot, dt: number): PillowEvent[] {
    const R = PILLOW_RULES;
    const { pillow } = this;
    const who = this.kicker(slot);
    if (!who) return [];
    Object.assign(pillow, aheadOf(who, 0.7), { vx: 0, vz: 0 });
    pillow.feathers -= R.holdLoss * dt;
    if (pillow.feathers <= 0) {
      const at = { x: pillow.x, z: pillow.z };
      pillow.feathers = 0;
      pillow.keeper = null;
      this.credit(otherSide(who.side), R.burst);
      this.tally.count(slot, 'federn');
      this.restUntil = this.clock.time + R.restS;
      return [{ type: 'burst', side: who.side, at }];
    }
    // Wer den Torraum verlässt, muss loslassen.
    const thrown = this.inBox(who, who.side) ? null : this.release(slot);
    return thrown ? [thrown] : [];
  }

  private nudge(who: Kicker, dt: number): void {
    const R = PILLOW_RULES;
    const { pillow } = this;
    const [dx, dz] = [pillow.x - who.x, pillow.z - who.z];
    const gap = Math.hypot(dx, dz) || 1e-6;
    const reach = R.radius + R.body;
    if (gap >= reach) return;
    const [nx, nz] = [dx / gap, dz / gap];
    pillow.x = who.x + nx * reach;
    pillow.z = who.z + nz * reach;
    const into = pillow.vx * nx + pillow.vz * nz;
    const lift = Math.max(0, who.stickX * nx + who.stickY * nz) * R.nudge;
    if (into >= lift) return;
    const give = (lift - into) * Math.min(1, dt * 20);
    pillow.vx += nx * give;
    pillow.vz += nz * give;
  }

  private walls(events: PillowEvent[]): void {
    const R = PILLOW_RULES;
    const { pillow } = this;
    const [limitX, limitZ] = [R.halfX - R.radius * 0.8, R.halfZ - R.radius * 0.8];
    if (Math.abs(pillow.z) > limitZ) {
      pillow.z = Math.sign(pillow.z) * limitZ;
      pillow.vz *= -R.bounce;
      if (Math.abs(pillow.vz) > 2.5) events.push({ type: 'wall', at: pillow });
    }
    if (Math.abs(pillow.x) <= limitX) return;
    const into: Side = pillow.x < 0 ? 0 : 1;
    if (Math.abs(pillow.z) > R.goalHalf) {
      pillow.x = Math.sign(pillow.x) * limitX;
      pillow.vx *= -R.bounce;
      if (Math.abs(pillow.vx) > 2.5) events.push({ type: 'wall', at: pillow });
      return;
    }
    if (Math.abs(pillow.x) < R.halfX) return;
    const won = otherSide(into);
    const by = this.lastKick !== null && this.sideOf(this.lastKick) === won ? this.lastKick : null;
    this.credit(won, this.bySize(won, R.goal), by ?? undefined);
    if (by !== null) this.tally.count(by, 'tor');
    this.restUntil = this.clock.time + R.restS;
    events.push({ type: 'goal', side: won, at: { x: pillow.x, z: pillow.z } });
  }
}
