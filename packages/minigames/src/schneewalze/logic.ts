/**
 * Logik von Schneewalze (rein, MG-216): Die Schlitten pendeln oben am Hang. Halten lässt den Ball
 * wachsen, Loslassen schickt ihn dort hinunter, wo der Schlitten gerade ist. Er färbt alle Felder
 * unter sich. Große Bälle rollen weiter und breiter, aber fremde, festgefahrene Bahnen neben ihnen
 * ziehen sie zur Seite. An Baumstümpfen platzen Bälle zu einem Klecks.
 */
import {
  MatchRules,
  Raster,
  Territory,
  arenaLayout,
  distance,
  type HighlightRule,
  type Point,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const WALZE_RULES = {
  cols: 14,
  rows: 10,
  /** Schlitten: Tempo und halber Pendelweg. */
  sledSpeed: 4.2,
  sledHalf: 6.2,
  /** So lange wächst ein Ball bis zur vollen Größe. */
  growS: 1.7,
  /** Halbe Breite der Bahn und Weg hinab, klein → groß. */
  radius: [0.5, 1.4],
  reach: [5, 11],
  rollSpeed: 7,
  /** So stark ziehen fremde Bahnen einen vollen Ball zur Seite (m/s). */
  slip: 4.5,
  /** Pause bis zum nächsten Ball, klein → groß. */
  reload: [0.9, 3.1],
  stumps: 3,
  stumpRadius: 0.45,
  splat: 1.5,
} as const;

export const HANG = new Raster(WALZE_RULES.cols, WALZE_RULES.rows);
export const WALZE_ARENA = arenaLayout({
  form: 'eckig',
  halfX: WALZE_RULES.cols / 2,
  halfZ: WALZE_RULES.rows / 2 + 1,
});
/** Hier oben fahren die Schlitten. */
export const SLED_Z = WALZE_RULES.rows / 2 + 0.7;

export interface Sled {
  readonly slot: Slot;
  /** Vorsprung auf der Pendelbahn (m). */
  readonly lead: number;
  x: number;
  heading: number;
  /** Seit wann A gehalten wird. */
  holdFrom: number | null;
  readyAt: number;
}

export interface Ball {
  readonly id: number;
  readonly slot: Slot;
  readonly size: number;
  readonly radius: number;
  x: number;
  z: number;
  readonly endZ: number;
}

export type WalzeEvent =
  | { type: 'roll'; ball: Ball }
  | { type: 'end'; ball: Ball; burst: boolean }
  | { type: 'grow'; slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'bahn',
    min: 12,
    text: (name, n) => `${name} färbt mit einem Ball ${n} Felder.`,
  },
  { kind: 'top', stat: 'baelle', min: 8, text: (name, n) => `${name} rollt ${n} Bälle los.` },
  {
    kind: 'top',
    stat: 'stumpf',
    min: 2,
    text: (name, n) => `${name} trifft ${n}× den Baumstumpf.`,
  },
];

const blend = ([from, to]: readonly [number, number], size: number) => from + (to - from) * size;

export class WalzeLogic extends MatchRules<'bahn' | 'baelle' | 'stumpf'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly sleds: Sled[];
  readonly slope = new Territory(HANG.size);
  readonly balls: Ball[] = [];
  readonly stumps: readonly Point[];
  /** Felder, die ein Ball neu gefärbt hat. */
  private readonly painted = new Map<number, number>();
  private count = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const lap = 4 * WALZE_RULES.sledHalf;
    this.sleds = slots.map((slot, index) => {
      const lead = (index * lap) / slots.length;
      return { slot, lead, ...this.sledAt(lead, 0), holdFrom: null, readyAt: 0 };
    });
    const stumps: Point[] = [];
    for (let tries = 0; stumps.length < WALZE_RULES.stumps && tries < 200; tries++) {
      const at = { x: rng.int(-5, 5), z: rng.int(-3, 1) };
      if (stumps.every((other) => distance(other, at) > 3.5)) stumps.push(at);
    }
    this.stumps = stumps;
  }

  sled(slot: Slot): Sled | undefined {
    return this.sleds.find((sled) => sled.slot === slot);
  }

  /** Wo ein Schlitten mit diesem Vorsprung zur Zeit `time` ist und wohin er schaut. */
  sledAt(lead: number, time: number): { x: number; heading: number } {
    const half = WALZE_RULES.sledHalf;
    const s = (lead + time * WALZE_RULES.sledSpeed) % (4 * half);
    const right = s < 2 * half;
    return { x: right ? s - half : 3 * half - s, heading: right ? Math.PI / 2 : -Math.PI / 2 };
  }

  /** Größe 0–1 des Balls, den ein Schlitten gerade hält. */
  charge(sled: Sled): number {
    if (sled.holdFrom === null) return 0;
    return Math.min(1, (this.clock.time - sled.holdFrom) / WALZE_RULES.growS);
  }

  /** A drücken: Ball anfangen; loslassen: hinunterrollen. */
  hold(slot: Slot, on: boolean): WalzeEvent | null {
    const sled = this.sled(slot);
    const now = this.clock.time;
    if (!sled || this.finished) return null;
    if (on) {
      if (sled.holdFrom !== null || now < sled.readyAt) return null;
      sled.holdFrom = now;
      return { type: 'grow', slot };
    }
    if (sled.holdFrom === null) return null;
    const size = this.charge(sled);
    sled.holdFrom = null;
    sled.readyAt = now + blend(WALZE_RULES.reload, size);
    const radius = blend(WALZE_RULES.radius, size);
    const top = WALZE_RULES.rows / 2;
    const endZ = Math.max(-top, top - blend(WALZE_RULES.reach, size));
    const ball = { id: ++this.count, slot, size, radius, x: sled.x, z: top, endZ };
    this.balls.push(ball);
    this.painted.set(ball.id, 0);
    this.tally.count(slot, 'baelle');
    return { type: 'roll', ball };
  }

  step(dt: number): WalzeEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: WalzeEvent[] = [];
    for (const sled of this.sleds) Object.assign(sled, this.sledAt(sled.lead, now));
    for (const ball of [...this.balls]) {
      ball.z -= WALZE_RULES.rollSpeed * dt;
      const side = this.pull(ball) * WALZE_RULES.slip * ball.size * dt;
      const edge = WALZE_RULES.cols / 2 - 0.5;
      ball.x = Math.max(-edge, Math.min(edge, ball.x + side));
      const stump = this.stumps.some(
        (at) => distance(at, ball) < WALZE_RULES.stumpRadius + ball.radius * 0.6,
      );
      if (stump) this.paint(ball, HANG.within(ball.x, ball.z, ball.radius * WALZE_RULES.splat));
      else this.paint(ball, this.under(ball));
      if (!stump && ball.z > ball.endZ) continue;
      this.balls.splice(this.balls.indexOf(ball), 1);
      this.tally.peak(ball.slot, 'bahn', this.painted.get(ball.id) ?? 0);
      this.painted.delete(ball.id);
      if (stump) this.tally.count(ball.slot, 'stumpf');
      events.push({ type: 'end', ball, burst: stump });
    }
    for (const slot of this.slots) this.board.set(slot, this.slope.count(slot));
    return events;
  }

  /** Felder der Zeile unter dem Ball. */
  under({ x, z, radius }: { x: number; z: number; radius: number }): number[] {
    if (Math.abs(z) >= WALZE_RULES.rows / 2) return [];
    const row = HANG.at(x, z);
    const { z: rowZ } = HANG.center(row);
    return HANG.within(x, rowZ, radius).filter((cell) => HANG.center(cell).z === rowZ);
  }

  private paint(ball: Ball, cells: readonly number[]): void {
    const fresh = this.slope.claimAll(cells, ball.slot);
    this.painted.set(ball.id, (this.painted.get(ball.id) ?? 0) + fresh);
  }

  /** Zug fremder Bahnen links (−1) und rechts (+1) neben dem Ball. */
  pull(ball: { slot: Slot; x: number; z: number; radius: number }): number {
    let pull = 0;
    for (const side of [-1, 1]) {
      const x = ball.x + side * (ball.radius + 0.5);
      if (Math.abs(x) > WALZE_RULES.cols / 2 || Math.abs(ball.z) >= WALZE_RULES.rows / 2) continue;
      const owner = this.slope.at(HANG.at(x, ball.z));
      if (owner !== 0 && owner !== ball.slot) pull += side;
    }
    return pull;
  }
}
