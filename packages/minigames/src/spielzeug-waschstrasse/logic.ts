/**
 * Logik von Spielzeug-Waschstraße (rein, MG-159): je Platz eine Waschbucht mit einem Auto, darauf
 * ein Raster aus Matschflecken. Der Schwamm folgt dem Stick und reibt nur in Bewegung. Der Hund
 * spritzt alle Buchten zugleich voll, außer die mit Plane.
 */
import { MatchRules, clampStick, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const WASCH_RULES = {
  /** Flecken quer und längs, Maße des Autos (halbe Breite, halbe Länge). */
  columns: 3,
  rows: 4,
  halfX: 0.75,
  halfZ: 1.15,
  /** Der Schwamm folgt dem Stick so schnell (1/s) und reibt so weit um sich. */
  follow: 14,
  sponge: 0.52,
  /** Matsch je Meter Reiben; so viel wirkt höchstens (m/s), wildes Rütteln bringt nichts. */
  scrub: 0.62,
  maxRub: 6.5,
  /** Fleck gilt ab hier als weg. */
  clean: 0.08,
  /** So voll ist ein neues Auto (Anteil der Flecken, von bis). */
  dirt: [0.55, 1],
  rollS: 0.9,
  full: 12,
  sparkle: 6,
  /** So oft rollt ein Rennauto herein, es zählt so viel mal. */
  racer: 0.2,
  racerTimes: 3,
  /** Wie viel ein halb sauberes Auto zählt: Anteil hoch `power`. */
  power: 2.4,
  /** Der Hund: Abstand (s, von bis), Ankündigung, Dauer des Schüttelns. */
  dogS: [5, 8],
  warnS: 1.5,
  shakeS: 0.7,
  splash: 0.75,
  splashSpots: 7,
} as const;

const R = WASCH_RULES;
export const SPOTS = Array.from({ length: R.columns * R.rows }, (_, n) => ({
  x: ((n % R.columns) - (R.columns - 1) / 2) * ((R.halfX * 2) / R.columns),
  z: (Math.floor(n / R.columns) - (R.rows - 1) / 2) * ((R.halfZ * 2) / R.rows),
}));

export interface Bay {
  readonly slot: Slot;
  stick: { x: number; y: number };
  /** Schwamm auf dem Auto (Mitte = 0/0). */
  x: number;
  z: number;
  /** Matsch je Fleck, 0 = sauber. */
  dirt: number[];
  /** So viele Autos sind schon draußen. */
  cars: number;
  /** Ein Rennauto: bringt mehrfach. */
  racer: boolean;
  covered: boolean;
  /** Bis dahin rollt das nächste Auto herein. */
  readyAt: number;
  /** Reibt gerade wirklich etwas weg. */
  rubbing: boolean;
}

export type WaschEvent =
  | { readonly type: 'dog' | 'shake' }
  | { readonly type: 'splash' | 'dry'; readonly slot: Slot }
  | {
      readonly type: 'out';
      readonly slot: Slot;
      readonly points: number;
      readonly clean: boolean;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'blank', min: 3, text: (n, c) => `${n} poliert ${c} Autos blitzblank.` },
  { kind: 'top', stat: 'nass', min: 2, text: (n, c) => `${n} wird ${c}× vom Hund geduscht.` },
];

export class WaschLogic extends MatchRules<'blank' | 'nass'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly bays: Bay[];
  /** Wann sich der Hund das nächste Mal schüttelt. */
  shakeAt = 0;
  private barked = false;
  private shaking = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.bays = slots.map((slot) => ({
      ...{ slot, stick: { x: 0, y: 0 }, x: 0, z: 0, dirt: this.muddy(), cars: 0, racer: false },
      ...{ covered: false, readyAt: 0, rubbing: false },
    }));
    this.planDog();
  }

  bay(slot: Slot): Bay | undefined {
    return this.bays.find((bay) => bay.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): null {
    const bay = this.bay(slot);
    if (bay) bay.stick = clampStick(x, y);
    return null;
  }

  cover(slot: Slot, on: boolean): null {
    const bay = this.bay(slot);
    if (bay) bay.covered = on && !this.finished;
    return null;
  }

  /** Sauberer Anteil 0 … 1; Reste unter `clean` zählen nicht. */
  share(bay: Bay): number {
    const left = bay.dirt.reduce((sum, value) => sum + (value > R.clean ? value : 0), 0);
    return Math.max(0, 1 - left / bay.dirt.length);
  }

  /** B: Auto hinausschicken. */
  send(slot: Slot): WaschEvent | null {
    const bay = this.bay(slot);
    const now = this.clock.time;
    if (!bay || this.finished || now < bay.readyAt || bay.covered) return null;
    const share = this.share(bay);
    const clean = share >= 1;
    const once = Math.floor(R.full * share ** R.power) + (clean ? R.sparkle : 0);
    const points = once * (bay.racer ? R.racerTimes : 1);
    this.board.add(slot, points);
    if (clean) this.tally.count(slot, 'blank');
    bay.cars++;
    bay.racer = this.rng.next() < R.racer;
    bay.dirt = this.muddy();
    bay.readyAt = now + R.rollS;
    return { type: 'out', slot, points, clean };
  }

  step(dt: number): WaschEvent[] {
    if (this.finished) return [];
    const events: WaschEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const bay of this.bays) this.rub(bay, dt);
    if (!this.barked && now >= this.shakeAt - R.warnS) {
      this.barked = true;
      events.push({ type: 'dog' });
    }
    if (!this.shaking && now >= this.shakeAt) {
      this.shaking = true;
      events.push({ type: 'shake' });
    }
    // Erst am Ende des Schüttelns spritzt es: Die Plane muss so lange oben bleiben.
    if (now >= this.shakeAt + R.shakeS) {
      for (const bay of this.bays) {
        if (now < bay.readyAt) continue;
        if (!bay.covered) this.splash(bay);
        events.push({ type: bay.covered ? 'dry' : 'splash', slot: bay.slot });
      }
      this.planDog();
    }
    return events;
  }

  private rub(bay: Bay, dt: number): void {
    const [fromX, fromZ] = [bay.x, bay.z];
    const blend = 1 - Math.exp(-dt * R.follow);
    bay.x += (bay.stick.x * R.halfX - bay.x) * blend;
    bay.z += (bay.stick.y * R.halfZ - bay.z) * blend;
    bay.rubbing = false;
    if (bay.covered || this.clock.time < bay.readyAt) return;
    const way = Math.min(R.maxRub * dt, Math.hypot(bay.x - fromX, bay.z - fromZ));
    for (const [n, spot] of SPOTS.entries()) {
      const left = bay.dirt[n] ?? 0;
      if (left <= 0 || Math.hypot(spot.x - bay.x, spot.z - bay.z) > R.sponge) continue;
      const next = left - way * R.scrub;
      bay.dirt[n] = next <= R.clean ? 0 : next;
      if (way > dt) bay.rubbing = true;
    }
  }

  private splash(bay: Bay): void {
    this.tally.count(bay.slot, 'nass');
    for (let n = 0; n < R.splashSpots; n++) {
      const spot = Math.floor(this.rng.next() * bay.dirt.length);
      bay.dirt[spot] = Math.min(1, (bay.dirt[spot] ?? 0) + R.splash);
    }
  }

  private muddy(): number[] {
    const [from, to] = R.dirt;
    const share = from + this.rng.next() * (to - from);
    return SPOTS.map(() => (this.rng.next() < share ? 0.6 + this.rng.next() * 0.4 : 0));
  }

  private planDog(): void {
    const [from, to] = R.dogS;
    this.shakeAt = this.clock.time + from + this.rng.next() * (to - from);
    this.barked = false;
    this.shaking = false;
  }
}
