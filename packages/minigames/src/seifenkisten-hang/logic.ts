/**
 * Logik von Seifenkisten-Hang (rein, MG-133): Alle rollen denselben Hang hinunter (x = Strecke,
 * z = quer). Strohballen sind lose: Wer einen trifft, verliert Tempo und stößt ihn weiter, auch
 * gegen andere Ballen und in fremde Spuren. Schanzen heben schnelle Kisten darüber hinweg.
 */
import {
  RaceRules,
  gapToLead,
  pullAlong,
  type HighlightRule,
  type Racer,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SOAPBOX_RULES = {
  course: 330,
  halfZ: 3.4,
  /** Endtempo auf freier Bahn (m/s) und wie schnell der Hang zieht (1/s). */
  speed: 10.5,
  pull: 0.75,
  steer: 5.2,
  /** Die Lenkung folgt träge (1/s): Wer spät lenkt, trifft. */
  steerPull: 6,
  kart: { length: 0.85, width: 0.5 },
  bale: { radius: 0.62, everyM: 4.4, keep: 0.42, kick: 0.85, friction: 1.6 },
  ramp: { everyM: 34, halfZ: 0.75, minSpeed: 6, airS: 0.95, boost: 1.22 },
  /** Windschatten: Wer hinten liegt, rollt etwas flotter. */
  draft: { per: 0.006, max: 0.07 },
  maxGap: 10,
} as const;

const R = SOAPBOX_RULES;

export interface Kart extends Racer {
  z: number;
  vz: number;
  stick: number;
  speed: number;
  /** Steht am Start, bis man sie mit dem Stick anstupst. */
  resting: boolean;
  airUntil: number;
  bumpedAt: number;
}

export interface Bale {
  readonly id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export interface Ramp {
  readonly x: number;
  readonly z: number;
}

export type SoapboxEvent =
  | { readonly type: 'bale'; readonly slot: Slot; readonly x: number; readonly z: number }
  | { readonly type: 'jump' | 'land' | 'finish'; readonly slot: Slot }
  | { readonly type: 'nudge'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'stroh', min: 4, text: (n, c) => `${n} pflügt durch ${c} Strohballen.` },
  { kind: 'top', stat: 'flug', min: 3, text: (n, c) => `${n} hebt ${c}× von der Schanze ab.` },
];

export class SoapboxLogic extends RaceRules<'stroh' | 'flug'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly course = R.course;
  readonly karts: Kart[];
  readonly bales: Bale[] = [];
  readonly ramps: Ramp[] = [];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    for (let x = 30; x < R.course - 20; x += R.ramp.everyM * (0.75 + rng.next() * 0.5)) {
      this.ramps.push({ x, z: (rng.next() * 2 - 1) * (R.halfZ - R.ramp.halfZ - 0.2) });
    }
    for (let x = 16; x < R.course - 6; x += R.bale.everyM * (0.5 + rng.next())) {
      const z = (rng.next() * 2 - 1) * (R.halfZ - R.bale.radius);
      const onRamp = this.ramps.some(
        (ramp) => x > ramp.x - 3.5 && x < ramp.x + 1 && Math.abs(ramp.z - z) < 1.6,
      );
      if (!onRamp) this.bales.push({ id: this.bales.length, x, z, vx: 0, vz: 0 });
    }
    this.karts = slots.map((slot, index) => ({
      ...{ slot, distance: 0, z: (index - (slots.length - 1) / 2) * 1.6, vz: 0, stick: 0 },
      ...{ speed: 2, resting: true, airUntil: 0, bumpedAt: -9 },
    }));
  }

  kart(slot: Slot): Kart | undefined {
    return this.karts.find((kart) => kart.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const kart = this.kart(slot);
    if (!kart) return;
    kart.stick = Math.max(-1, Math.min(1, y));
    if (Math.hypot(x, y) > 0.2) kart.resting = false;
  }

  flying(kart: Kart): boolean {
    return this.clock.time < kart.airUntil;
  }

  /** Höhe über dem Hang. */
  height(kart: Kart): number {
    const left = kart.airUntil - this.clock.time;
    if (left <= 0) return 0;
    const p = 1 - left / R.ramp.airS;
    return 4 * 1.5 * p * (1 - p);
  }

  step(dt: number): SoapboxEvent[] {
    if (this.finished) return [];
    const events: SoapboxEvent[] = [];
    this.clock.tick(dt);
    for (const kart of this.karts) this.move(kart, dt, events);
    this.jostle(events);
    this.rollBales(dt);
    for (const kart of this.karts) pullAlong(kart, this.karts, R.maxGap);
    const winner = this.settle(this.karts);
    if (winner !== null) events.push({ type: 'finish', slot: winner });
    return events;
  }

  private move(kart: Kart, dt: number, events: SoapboxEvent[]): void {
    if (kart.resting) return;
    const { slot } = kart;
    const now = this.clock.time;
    const flying = this.flying(kart);
    const draft = 1 + Math.min(R.draft.max, gapToLead(kart, this.karts) * R.draft.per);
    if (!flying) {
      kart.speed += (R.speed * draft - kart.speed) * Math.min(1, R.pull * dt);
      kart.vz += (kart.stick * R.steer - kart.vz) * Math.min(1, R.steerPull * dt);
    }
    const before = kart.distance;
    kart.distance += kart.speed * dt;
    const edge = R.halfZ - R.kart.width;
    kart.z += kart.vz * dt;
    if (Math.abs(kart.z) > edge) {
      // Am Rand schleift die Kiste.
      kart.z = Math.sign(kart.z) * edge;
      kart.vz = 0;
      kart.speed *= Math.exp(-0.5 * dt);
    }
    if (flying && now + dt >= kart.airUntil) events.push({ type: 'land', slot });
    if (flying) return;
    const ramp = this.ramps.find(
      (one) => one.x > before && one.x <= kart.distance && Math.abs(one.z - kart.z) < R.ramp.halfZ,
    );
    if (ramp && kart.speed >= R.ramp.minSpeed) {
      kart.airUntil = now + R.ramp.airS;
      kart.speed = Math.max(kart.speed, R.speed * R.ramp.boost);
      this.tally.count(slot, 'flug');
      events.push({ type: 'jump', slot });
      return;
    }
    for (const bale of this.bales) this.hit(kart, bale, events);
  }

  private hit(kart: Kart, bale: Bale, events: SoapboxEvent[]): void {
    const [dx, dz] = [bale.x - kart.distance, bale.z - kart.z];
    const gap = Math.hypot(dx, dz);
    const reach = R.bale.radius + R.kart.width;
    if (gap >= reach || dx < -0.2) return;
    const into = kart.speed - bale.vx;
    if (into <= 0) return;
    const { slot } = kart;
    // Der Ballen fliegt in Stoßrichtung davon, die Kiste behält nur einen Teil ihres Tempos.
    bale.vx = kart.speed * R.bale.kick;
    bale.vz += (dz / Math.max(gap, 0.2)) * into * 0.55;
    bale.x = kart.distance + Math.max(dx, reach * 0.8);
    kart.speed -= into * (1 - R.bale.keep);
    kart.bumpedAt = this.clock.time;
    this.tally.count(slot, 'stroh');
    events.push({ type: 'bale', slot, x: bale.x, z: bale.z });
  }

  private rollBales(dt: number): void {
    const { bale } = R;
    const keep = Math.exp(-bale.friction * dt);
    const moving = this.bales.filter(({ vx, vz }) => Math.hypot(vx, vz) > 0.05);
    for (const one of moving) {
      one.x += one.vx * dt;
      one.z += one.vz * dt;
      one.vx *= keep;
      one.vz *= keep;
      const edge = R.halfZ - bale.radius;
      if (Math.abs(one.z) > edge) {
        one.z = Math.sign(one.z) * edge;
        one.vz *= -0.4;
      }
      for (const other of this.bales) {
        const [dx, dz] = [other.x - one.x, other.z - one.z];
        const gap = Math.hypot(dx, dz);
        if (other === one || gap >= bale.radius * 2 || gap < 1e-6) continue;
        const [nx, nz] = [dx / gap, dz / gap];
        const push = one.vx * nx + one.vz * nz;
        other.x += nx * (bale.radius * 2 - gap);
        other.z += nz * (bale.radius * 2 - gap);
        if (push <= 0) continue;
        one.vx -= nx * push * 0.8;
        one.vz -= nz * push * 0.8;
        other.vx += nx * push * 0.8;
        other.vz += nz * push * 0.8;
      }
    }
  }

  /** Kisten nebeneinander schieben sich quer weg. */
  private jostle(events: SoapboxEvent[]): void {
    this.karts.forEach((a, index) => {
      for (const b of this.karts.slice(index + 1)) {
        if (Math.abs(a.distance - b.distance) > R.kart.length * 1.6) continue;
        if (this.flying(a) !== this.flying(b)) continue;
        const gap = b.z - a.z;
        const overlap = R.kart.width * 2 - Math.abs(gap);
        if (overlap <= 0) continue;
        const way = gap < 0 ? -1 : 1;
        const edge = R.halfZ - R.kart.width;
        a.z = Math.max(-edge, Math.min(edge, a.z - (way * overlap) / 2));
        b.z = Math.max(-edge, Math.min(edge, b.z + (way * overlap) / 2));
        if ((a.vz - b.vz) * way < 2) continue;
        [a.vz, b.vz] = [b.vz, a.vz];
        events.push({ type: 'nudge', slot: a.slot });
      }
    });
  }
}
