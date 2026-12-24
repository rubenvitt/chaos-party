/**
 * Logik von Gartenparcours (rein, MG-088): Rundkurs um den Gartenteich gegen den Uhrzeigersinn.
 * Fortschritt ist der Winkel. Quer über den Weg liegen Schlauch, Hecke und Beet, dazu Rechen, die
 * nach jedem Treffer woanders landen und mit jeder Runde des Ersten mehr werden.
 */
import {
  createWalker,
  gapToLead,
  headingOf,
  hopHeight,
  isHopping,
  isStunned,
  NO_HOP,
  polar,
  RaceRules,
  setWalkerStick,
  stunWalker,
  tryHop,
  type HighlightRule,
  type HopState,
  type Point,
  type Racer,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const GARTEN_RULES = {
  laps: 6,
  /** Eine Runde zählt so viele Meter, egal ob innen oder außen gelaufen. */
  lapM: 40,
  inner: 4.6,
  outer: 8,
  speed: 5.4,
  mudFactor: 0.42,
  /** In der Luft geht es langsamer voran: Dauerhüpfen lohnt sich nicht. */
  airFactor: 0.6,
  hop: { airS: 0.7, restS: 0.25 },
  apex: 1.1,
  /** Schlauch: niedrig, Hecke: hoch. Wer zu tief ist, stolpert bzw. prallt ab. */
  hose: { angle: 0.6, height: 0.2, stunS: 0.6 },
  hedge: { angle: 2.7, height: 0.45, stunS: 0.35, back: 0.16 },
  mud: { from: 4.1, to: 4.55 },
  rake: { reach: 0.55, stunS: 1.2, first: 3, perLap: 2, max: 11, height: 0.15 },
  /** Körpergröße beim Anrempeln und Aufholhilfe je Meter Rückstand. */
  body: 0.42,
  hurry: { per: 0.016, max: 0.26 },
} as const;

const R = GARTEN_RULES;
const TURN = Math.PI * 2;

export interface Runner extends Racer, WalkerState {
  hop: HopState;
  /** Zurückgelegter Winkel seit dem Start. */
  angle: number;
}

export interface Rake extends Point {
  readonly id: number;
  x: number;
  z: number;
  /** Zuletzt hochgeschnellt (für die Anzeige) und wieder scharf ab. */
  hitAt: number;
  liveAt: number;
}

export type GartenEvent =
  | { readonly type: 'trip' | 'bonk' | 'lap' | 'finish'; readonly slot: Slot }
  | { readonly type: 'rake'; readonly slot: Slot; readonly rake: Rake };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'rechen', min: 2, text: (n, c) => `${n} tritt ${c}× auf einen Rechen.` },
  { kind: 'top', stat: 'hecke', min: 2, text: (n, c) => `${n} umarmt ${c}× die Hecke.` },
];

export class GartenLogic extends RaceRules<'rechen' | 'hecke'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.laps * R.lapM;
  readonly runners: Runner[];
  readonly rakes: Rake[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.runners = slots.map((slot, index) => {
      const at = polar(0, R.inner + 0.5 + (index * 2.6) / Math.max(1, slots.length - 1));
      return { slot, distance: 0, angle: 0, hop: { ...NO_HOP }, ...createWalker(at.x, at.z, 0) };
    });
    for (let n = 0; n < R.rake.first; n++) this.addRake();
  }

  runner(slot: Slot): Runner | undefined {
    return this.runners.find((runner) => runner.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const runner = this.runner(slot);
    if (runner) setWalkerStick(runner, x, y);
  }

  hop(slot: Slot): boolean {
    const runner = this.runner(slot);
    if (!runner || this.finished || isStunned(runner, this.clock.time)) return false;
    return tryHop(runner.hop, this.clock.time, R.hop);
  }

  heightOf(runner: Runner): number {
    return hopHeight(runner.hop, this.clock.time, R.apex);
  }

  inMud({ angle }: Pick<Runner, 'angle'>): boolean {
    const at = ((angle % TURN) + TURN) % TURN;
    return at >= R.mud.from && at <= R.mud.to;
  }

  step(dt: number): GartenEvent[] {
    if (this.finished) return [];
    const events: GartenEvent[] = [];
    this.clock.tick(dt);
    for (const runner of this.runners) this.run(runner, dt, events);
    this.jostle();
    const lap = Math.floor(Math.max(...this.runners.map(({ angle }) => angle)) / TURN);
    const rakes = Math.min(R.rake.max, R.rake.first + lap * R.rake.perLap);
    if (this.rakes.length < rakes) this.addRake();
    const winner = this.settle(this.runners);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private run(runner: Runner, dt: number, events: GartenEvent[]): void {
    const now = this.clock.time;
    if (isStunned(runner, now)) return;
    const { stickX, stickY, slot } = runner;
    const airborne = isHopping(runner.hop, now);
    const hurry = Math.min(R.hurry.max, gapToLead(runner, this.runners) * R.hurry.per);
    const ground = airborne ? R.airFactor : this.inMud(runner) ? R.mudFactor : 1;
    const speed = R.speed * (1 + hurry) * ground;
    const before = runner.angle;
    this.moveTo(runner, runner.x + stickX * speed * dt, runner.z + stickY * speed * dt);
    if (Math.hypot(stickX, stickY) > 0.2) runner.heading = headingOf(stickX, stickY);
    this.barriers(runner, before, events);
    if (Math.floor(runner.angle / TURN) > Math.floor(before / TURN) && runner.angle > 1) {
      events.push({ type: 'lap', slot });
    }
    if (this.heightOf(runner) > R.rake.height) return;
    for (const rake of this.rakes) {
      if (now < rake.liveAt) continue;
      if (Math.hypot(rake.x - runner.x, rake.z - runner.z) > R.rake.reach) continue;
      stunWalker(runner, now, R.rake.stunS);
      this.tally.count(slot, 'rechen');
      events.push({ type: 'rake', slot, rake: { ...rake } });
      rake.hitAt = now;
      rake.liveAt = now + R.rake.stunS + 0.4;
      this.placeRake(rake);
      return;
    }
  }

  /** Setzt die Figur auf den Weg und zählt den Winkel mit. */
  private moveTo(runner: Runner, x: number, z: number): void {
    const far = Math.hypot(x, z) || 1;
    const radius = Math.max(R.inner, Math.min(R.outer, far));
    const turn = Math.atan2(z, x) - Math.atan2(runner.z, runner.x);
    runner.x = (x / far) * radius;
    runner.z = (z / far) * radius;
    // Kürzester Weg, auch über die Naht bei ±π.
    runner.angle += turn - Math.round(turn / TURN) * TURN;
    runner.distance = Math.max(0, (runner.angle / TURN) * R.lapM);
  }

  private barriers(runner: Runner, before: number, events: GartenEvent[]): void {
    const now = this.clock.time;
    const height = this.heightOf(runner);
    const crossed = (at: number) =>
      Math.floor((runner.angle - at) / TURN) > Math.floor((before - at) / TURN);
    if (crossed(R.hose.angle) && height < R.hose.height) {
      stunWalker(runner, now, R.hose.stunS);
      events.push({ type: 'trip', slot: runner.slot });
    }
    if (crossed(R.hedge.angle) && height < R.hedge.height) {
      const at = polar(
        Math.atan2(runner.z, runner.x) - R.hedge.back,
        Math.hypot(runner.x, runner.z),
      );
      this.moveTo(runner, at.x, at.z);
      stunWalker(runner, now, R.hedge.stunS);
      this.tally.count(runner.slot, 'hecke');
      events.push({ type: 'bonk', slot: runner.slot });
    }
  }

  private jostle(): void {
    const now = this.clock.time;
    this.runners.forEach((a, index) => {
      for (const b of this.runners.slice(index + 1)) {
        if (isHopping(a.hop, now) !== isHopping(b.hop, now)) continue;
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const gap = Math.hypot(dx, dz) || 0.01;
        const push = (2 * R.body - gap) / 2;
        if (push <= 0) continue;
        this.nudge(a, (-dx / gap) * push, (-dz / gap) * push);
        this.nudge(b, (dx / gap) * push, (dz / gap) * push);
      }
    });
  }

  /** Rempeln schiebt nur nach innen oder außen, nie über ein Hindernis. */
  private nudge(runner: Runner, dx: number, dz: number): void {
    const far = Math.hypot(runner.x, runner.z);
    const out = (runner.x * dx + runner.z * dz) / far;
    const radius = Math.max(R.inner, Math.min(R.outer, far + out));
    runner.x *= radius / far;
    runner.z *= radius / far;
  }

  private addRake(): void {
    const rake = { id: this.rakes.length, x: 0, z: 0, hitAt: -9, liveAt: 0 };
    this.placeRake(rake);
    this.rakes.push(rake);
  }

  /** Neuer Platz: weg von Schlauch, Hecke, Beet, anderen Rechen und Läufern. */
  private placeRake(rake: Rake): void {
    for (let tries = 0; tries < 40; tries++) {
      const angle = this.rng.next() * TURN;
      const at = polar(angle, R.inner + 0.4 + this.rng.next() * (R.outer - R.inner - 0.8));
      const near = (other: Point) => Math.hypot(other.x - at.x, other.z - at.z) < 1.8;
      const blocked = [R.hose.angle, R.hedge.angle, R.mud.from, R.mud.to].some(
        (spot) => Math.abs(spot - angle) < 0.35,
      );
      if (blocked || this.rakes.some(near) || this.runners.some(near)) continue;
      Object.assign(rake, at);
      return;
    }
  }
}
