/**
 * Logik von Kettenkarussell (rein, MG-140): Alle Sitze hängen am selben drehenden Rad. Der Stick
 * schwingt den eigenen Sitz weiter hinaus (und damit höher) oder hinein und lässt ihn vor- oder
 * nacheilen. An festen Pfosten hängen Ringe innen, in der Mitte oder außen. Wer zuerst genug Ringe
 * hat, gewinnt.
 */
import {
  LagTrim,
  MatchRules,
  arenaLayout,
  clampStick,
  polar,
  wrapAngle,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RIDE_RULES = {
  goal: 24,
  posts: 7,
  /** Drehung des Rads (rad/s): fährt an und wechselt dann langsam das Tempo. */
  turn: { base: 1.15, swing: 0.25, everyS: 17, startS: 2 },
  /** Abstand des Sitzes zur Mitte (m). */
  reach: { min: 2.5, max: 5.3, rest: 3.6 },
  /** Schwung nach außen (m/s²), Rückzug zur Ruhelage und Dämpfung (1/s). */
  swing: 11,
  settle: 3.4,
  damping: 2.6,
  /** Vor- und Nacheilen (rad/s², rad). */
  lead: { push: 2.6, settle: 1.8, damping: 2.4, max: 1.05 },
  /** Höhen der Ringe als Abstand zur Mitte (m). */
  ringAt: [2.9, 3.9, 4.9],
  ring: { reach: 0.5, windowS: 0.2, backS: 1.7 },
  missS: 1,
  tangle: { angle: 0.3, reach: 0.75, s: 1.1, freeS: 1.2 },
  golden: 0.18,
} as const;

const R = RIDE_RULES;
export const FAIR = arenaLayout({ form: 'rund', radius: 6 });

export interface Seat {
  readonly slot: Slot;
  /** Fester Platz am Rad (rad). */
  readonly base: number;
  stick: { x: number; y: number };
  reach: number;
  reachSpeed: number;
  /** Vor (positiv) oder hinter dem eigenen Platz (rad). */
  lead: number;
  leadSpeed: number;
  readyAt: number;
  tangledUntil: number;
  freeUntil: number;
  /** Letzter Griff, für die Ansicht. */
  grabAt: number;
}

export interface Ring {
  readonly id: number;
  /** Fester Winkel des Pfostens (rad). */
  readonly angle: number;
  reach: number;
  golden: boolean;
  /** Hängt wieder ab (s). */
  backAt: number;
}

export type RideEvent =
  | { readonly type: 'ring'; readonly slot: Slot; readonly ring: Ring; readonly golden: boolean }
  | { readonly type: 'miss' | 'done'; readonly slot: Slot }
  | { readonly type: 'back'; readonly ring: Ring }
  | { readonly type: 'tangle'; readonly a: Slot; readonly b: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'daneben', min: 4, text: (n, c) => `${n} greift ${c}× ins Leere.` },
  { kind: 'top', stat: 'knoten', min: 2, text: (n, c) => `${n} hängt ${c}× in fremden Ketten.` },
];

/** Höhe des Sitzes über dem Boden: je weiter draußen, desto höher. */
export const seatHeight = (reach: number): number => 0.7 + ((reach - 2.2) / 3.1) ** 2 * 1.9;

export class RideLogic extends MatchRules<'daneben' | 'knoten'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly seats: Seat[];
  readonly rings: Ring[];
  /** Drehwinkel und Tempo des Rads. */
  wheel = 0;
  speed = 0;
  winner: Slot | null = null;
  private readonly trim = new LagTrim();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.seats = slots.map((slot, index) => ({
      ...{ slot, base: (index / slots.length) * Math.PI * 2, stick: { x: 0, y: 0 } },
      ...{ reach: R.reach.min, reachSpeed: 0, lead: 0, leadSpeed: 0 },
      ...{ readyAt: 0, tangledUntil: 0, freeUntil: 0, grabAt: -9 },
    }));
    this.rings = Array.from({ length: R.posts }, (_, id) => ({
      ...{ id, angle: ((id + 0.5) / R.posts) * Math.PI * 2, backAt: 0 },
      ...this.hang(),
    }));
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  seat(slot: Slot): Seat | undefined {
    return this.seats.find((seat) => seat.slot === slot);
  }

  /** Winkel des Sitzes in der Welt. */
  angleOf(seat: Seat): number {
    return wrapAngle(this.wheel + seat.base + seat.lead);
  }

  place(seat: Seat): { x: number; y: number; z: number } {
    return { ...polar(this.angleOf(seat), seat.reach), y: seatHeight(seat.reach) };
  }

  hangs(ring: Ring): boolean {
    return this.clock.time >= ring.backAt;
  }

  tangled(seat: Seat): boolean {
    return this.clock.time < seat.tangledUntil;
  }

  /** Stick hoch = hinaus, runter = hinein, rechts = vor, links = zurück. */
  steer(slot: Slot, x: number, y: number): void {
    const seat = this.seat(slot);
    if (seat) seat.stick = clampStick(x, y);
  }

  /** Sekunden, bis der Sitz auf Höhe des Rings ist (negativ = vorbei). */
  timeTo(seat: Seat, ring: Ring): number {
    return wrapAngle(ring.angle - this.angleOf(seat)) / Math.max(0.2, this.speed + seat.leadSpeed);
  }

  press(slot: Slot): RideEvent | null {
    const seat = this.seat(slot);
    const now = this.clock.time;
    if (!seat || this.finished || this.tangled(seat) || now < seat.readyAt) return null;
    seat.grabAt = now;
    const near = this.rings
      .filter((ring) => this.hangs(ring) && Math.abs(ring.reach - seat.reach) < R.ring.reach)
      .map((ring) => ({ ring, at: now + this.timeTo(seat, ring) }))
      .sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0];
    const off = near ? Math.abs(this.trim.offset(slot, now, near.at)) : Infinity;
    if (near) this.trim.learn(slot, now, near.at);
    if (!near || off > R.ring.windowS) {
      seat.readyAt = now + R.missS;
      this.tally.count(slot, 'daneben');
      return { type: 'miss', slot };
    }
    const { ring } = near;
    const { golden } = ring;
    ring.backAt = now + R.ring.backS;
    this.board.set(slot, Math.min(R.goal, this.board.get(slot) + (golden ? 3 : 1)));
    return { type: 'ring', slot, ring, golden };
  }

  step(dt: number): RideEvent[] {
    if (this.finished) return [];
    const events: RideEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const { base, everyS, startS, swing } = R.turn;
    this.speed =
      (base + swing * Math.sin((now / everyS) * Math.PI * 2)) * Math.min(1, now / startS);
    this.wheel = wrapAngle(this.wheel + this.speed * dt);
    for (const ring of this.rings) {
      if (ring.backAt === 0 || now < ring.backAt) continue;
      Object.assign(ring, { backAt: 0, ...this.hang() });
      events.push({ type: 'back', ring });
    }
    for (const seat of this.seats) this.sway(seat, dt);
    this.tangle(events);
    const first = this.seats.find(({ slot }) => this.board.get(slot) >= R.goal);
    if (first) {
      this.winner = first.slot;
      events.push({ type: 'done', slot: first.slot });
    }
    return events;
  }

  private hang(): { reach: number; golden: boolean } {
    const reach = this.rng.pick(R.ringAt);
    return { reach, golden: this.rng.next() < R.golden };
  }

  private sway(seat: Seat, dt: number): void {
    const { lead, reach } = R;
    const stick = this.tangled(seat) ? { x: 0, y: 0 } : seat.stick;
    const pull = (reach.rest - seat.reach) * R.settle;
    seat.reachSpeed += (stick.y * R.swing + pull - seat.reachSpeed * R.damping) * dt;
    seat.reach += seat.reachSpeed * dt;
    if (seat.reach < reach.min || seat.reach > reach.max) {
      seat.reach = Math.max(reach.min, Math.min(reach.max, seat.reach));
      seat.reachSpeed = 0;
    }
    const back = -seat.lead * lead.settle;
    seat.leadSpeed += (stick.x * lead.push + back - seat.leadSpeed * lead.damping) * dt;
    seat.lead += seat.leadSpeed * dt;
    if (Math.abs(seat.lead) <= lead.max) return;
    seat.lead = Math.sign(seat.lead) * lead.max;
    seat.leadSpeed = 0;
  }

  private tangle(events: RideEvent[]): void {
    const now = this.clock.time;
    this.seats.forEach((a, index) => {
      for (const b of this.seats.slice(index + 1)) {
        if (now < Math.max(a.freeUntil, b.freeUntil)) continue;
        const gap = Math.abs(wrapAngle(this.angleOf(a) - this.angleOf(b)));
        if (gap > R.tangle.angle || Math.abs(a.reach - b.reach) > R.tangle.reach) continue;
        for (const seat of [a, b]) {
          seat.tangledUntil = now + R.tangle.s;
          seat.freeUntil = seat.tangledUntil + R.tangle.freeS;
          seat.leadSpeed = 0;
          this.tally.count(seat.slot, 'knoten');
        }
        events.push({ type: 'tangle', a: a.slot, b: b.slot });
      }
    });
  }
}
