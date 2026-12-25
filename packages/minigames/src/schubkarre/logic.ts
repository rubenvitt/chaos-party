/**
 * Logik von Schubkarre (rein, MG-135): Kürbisse liegen außen auf dem Feld, der Marktwagen steht in
 * der Mitte. Beladen fährt die Karre langsamer, und jede Kurve neigt sie: Neigung = Drehung ×
 * Tempo × Last. Kippt sie um, liegen alle Kürbisse wieder auf der Wiese.
 */
import {
  MatchRules,
  arenaLayout,
  bounceBounds,
  bouncePucks,
  clampStick,
  distance,
  driveVehicle,
  polar,
  turnTowards,
  vehicleSpeed,
  type HighlightRule,
  type Vehicle,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KARREN_RULES = {
  radius: 6.6,
  body: 0.6,
  drive: { speed: 4.3, pull: 3.5, grip: 9, turn: 3.4 },
  /** Jeder Kürbis macht so viel langsamer. */
  loadSlows: 0.07,
  capacity: 6,
  market: 1.5,
  /** Neigung: Anteil ohne Last, je Kürbis, wie schnell sie folgt (1/s); bei 1 kippt die Karre. */
  lean: { empty: 0.12, per: 0.31, follow: 4.5, bump: 0.16 },
  dizzyS: 1.1,
  pumpkins: 13,
  growS: 0.5,
} as const;

const R = KARREN_RULES;
export const FIELD = arenaLayout({ form: 'rund', radius: R.radius });

/** Punkte einer Fuhre: 1, 3, 6, 10, 15, 21. */
export const loadValue = (count: number): number => (count * (count + 1)) / 2;

export interface Pumpkin {
  readonly id: number;
  readonly x: number;
  readonly z: number;
}

export interface Barrow extends Vehicle {
  readonly slot: Slot;
  stick: { x: number; y: number };
  load: number;
  /** −1 … 1: links bzw. rechts, bei ±1 kippt sie um. */
  lean: number;
  dizzyUntil: number;
}

export type BarrowEvent =
  | { readonly type: 'load'; readonly slot: Slot; readonly load: number }
  | { readonly type: 'tip'; readonly slot: Slot; readonly lost: number }
  | { readonly type: 'sell'; readonly slot: Slot; readonly load: number; readonly points: number };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'fuhre', min: 4, text: (n, c) => `${n} bringt ${c} Kürbisse auf einmal.` },
  { kind: 'top', stat: 'kipp', min: 2, text: (n, c) => `${n} kippt ${c}× die Karre aus.` },
];

export class BarrowLogic extends MatchRules<'fuhre' | 'kipp'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly barrows: Barrow[];
  readonly pumpkins: Pumpkin[] = [];
  private nextId = 0;
  private growAt = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.barrows = slots.map((slot, index) => {
      const angle = (index / slots.length) * Math.PI * 2 + Math.PI / 4;
      const { x, z } = polar(angle, 2.6);
      return {
        ...{ slot, x, z, vx: 0, vz: 0, heading: Math.atan2(x, z) },
        ...{ stick: { x: 0, y: 0 }, load: 0, lean: 0, dizzyUntil: 0 },
      };
    });
    while (this.pumpkins.length < R.pumpkins) this.grow();
  }

  barrow(slot: Slot): Barrow | undefined {
    return this.barrows.find((barrow) => barrow.slot === slot);
  }

  steer(slot: Slot, x: number, y: number): void {
    const barrow = this.barrow(slot);
    if (barrow) barrow.stick = clampStick(x, y);
  }

  dizzy(barrow: Barrow): boolean {
    return this.clock.time < barrow.dizzyUntil;
  }

  step(dt: number): BarrowEvent[] {
    if (this.finished) return [];
    const events: BarrowEvent[] = [];
    this.clock.tick(dt);
    if (this.pumpkins.length < R.pumpkins && this.clock.time >= this.growAt) this.grow();
    for (const barrow of this.barrows) this.move(barrow, dt);
    for (const { a, b, speed } of bouncePucks(this.barrows, R.body * 2, 0.5)) {
      // Ein Rempler von der Seite wirft beide aus dem Gleichgewicht, Beladene mehr.
      for (const [who, other] of [
        [a, b],
        [b, a],
      ] as const) {
        const side =
          (other.x - who.x) * Math.cos(who.heading) - (other.z - who.z) * Math.sin(who.heading);
        who.lean -= Math.sign(side) * speed * R.lean.bump * (who.load / 3);
      }
    }
    for (const barrow of this.barrows) {
      if (Math.abs(barrow.lean) >= 1 && barrow.load > 0) this.tip(barrow, events);
      this.pick(barrow, events);
      this.sell(barrow, events);
    }
    return events;
  }

  private move(barrow: Barrow, dt: number): void {
    const { lean } = R;
    const dizzy = this.dizzy(barrow);
    const push = dizzy ? 0 : Math.hypot(barrow.stick.x, barrow.stick.y);
    const rate = push > 0 ? turnTowards(barrow, barrow.stick, dt, R.drive.turn) : 0;
    const speed = R.drive.speed * (1 - barrow.load * R.loadSlows);
    driveVehicle(barrow, push, dt, { ...R.drive, speed });
    bounceBounds(barrow, FIELD.bounds, R.body, 0.2);
    const share = Math.min(1, vehicleSpeed(barrow).along / R.drive.speed);
    const want = (rate / R.drive.turn) * share * (lean.empty + barrow.load * lean.per) * 1.35;
    barrow.lean += (want - barrow.lean) * Math.min(1, lean.follow * dt);
  }

  private tip(barrow: Barrow, events: BarrowEvent[]): void {
    const { load: lost, slot } = barrow;
    const side = barrow.heading + Math.sign(barrow.lean) * (Math.PI / 2);
    for (let n = 0; n < lost; n++) {
      const angle = side + (n - (lost - 1) / 2) * 0.45;
      const reach = 1.1 + this.rng.next() * 0.9;
      const spot = {
        ...{ x: barrow.x + Math.sin(angle) * reach, z: barrow.z + Math.cos(angle) * reach },
        ...{ vx: 0, vz: 0 },
      };
      bounceBounds(spot, FIELD.bounds, 0.5, 0);
      this.pumpkins.push({ id: this.nextId++, x: spot.x, z: spot.z });
    }
    Object.assign(barrow, { load: 0, lean: 0, dizzyUntil: this.clock.time + R.dizzyS });
    this.tally.count(slot, 'kipp');
    events.push({ type: 'tip', slot, lost });
  }

  private pick(barrow: Barrow, events: BarrowEvent[]): void {
    if (barrow.load >= R.capacity || this.dizzy(barrow)) return;
    const index = this.pumpkins.findIndex((one) => distance(one, barrow) < R.body + 0.35);
    if (index < 0) return;
    this.pumpkins.splice(index, 1);
    this.growAt = Math.max(this.growAt, this.clock.time + R.growS);
    barrow.load++;
    events.push({ type: 'load', slot: barrow.slot, load: barrow.load });
  }

  private sell(barrow: Barrow, events: BarrowEvent[]): void {
    const { load, slot } = barrow;
    if (load === 0 || Math.hypot(barrow.x, barrow.z) > R.market) return;
    const points = loadValue(load);
    barrow.load = 0;
    this.board.add(slot, points);
    this.tally.peak(slot, 'fuhre', load);
    events.push({ type: 'sell', slot, load, points });
  }

  private grow(): void {
    this.growAt = this.clock.time + R.growS;
    for (let attempt = 0; attempt < 20; attempt++) {
      const at = polar(this.rng.next() * Math.PI * 2, 3.3 + this.rng.next() * 2.6);
      const free =
        this.pumpkins.every((one) => distance(one, at) > 1.2) &&
        this.barrows.every((barrow) => distance(barrow, at) > 1.5);
      if (!free) continue;
      this.pumpkins.push({ id: this.nextId++, ...at });
      return;
    }
  }
}
