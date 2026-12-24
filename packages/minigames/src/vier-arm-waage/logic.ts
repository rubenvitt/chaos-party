/**
 * Logik der Vier-Arm-Waage (rein, MG-076): Gewichte liegen herum, wer eins trägt, legt es mit A in
 * eine Schale. Die tiefste Schale bringt ihrem Platz laufend Punkte. Hängt eine viel zu tief,
 * rutscht sie nach kurzer Vorwarnung leer, egal wer das letzte Gewicht hineingelegt hat.
 */
import {
  createWalker,
  MatchRules,
  polar,
  setWalkerStick,
  slideWalker,
  type Bounds,
  type HighlightRule,
  type Point,
  type SlidingWalker,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const WAAGE_RULES = {
  bounds: { kind: 'circle', radius: 6.2 },
  speed: 5,
  body: 0.5,
  /** Schalen: Abstand von der Mitte, Radius, Reichweite zum Ablegen. */
  arm: 3.1,
  panR: 0.95,
  reach: 1.75,
  post: 0.7,
  grabR: 0.85,
  /** Punkte je s für die tiefste und die zweittiefste Schale. */
  pay: [1, 0.5],
  /** So viele kg über dem Schnitt der anderen rutscht eine Schale leer. */
  limit: 6.5,
  /** Das kostet eine ausgekippte Schale ihren Besitzer. */
  mess: 5,
  warnS: 1.4,
  /** Mehr passt nicht: Das älteste fällt heraus. */
  room: 5,
  dropRestS: 0.35,
  /** So viele Gewichte liegen je Platz mindestens herum. */
  loose: 1.5,
  spawnS: 0.7,
} as const;

const AREA: Bounds = WAAGE_RULES.bounds;

export interface Load extends Point {
  readonly id: number;
  readonly kg: number;
}

export interface Pan extends Point {
  readonly index: number;
  /** Wem die Schale gehört (`null` = niemandem). */
  readonly owner: Slot | null;
  loads: Load[];
  /** Rutscht dann leer (`null` = keine Gefahr). */
  dumpAt: number | null;
}

export interface Carrier extends SlidingWalker {
  readonly slot: Slot;
  carries: Load | null;
  emptyUntil: number;
}

export type WaageEvent =
  | { readonly type: 'grab'; readonly slot: Slot }
  | { readonly type: 'put'; readonly slot: Slot; readonly pan: Pan; readonly kg: number }
  | { readonly type: 'point'; readonly slot: Slot; readonly pan: Pan }
  | { readonly type: 'warn' | 'dump'; readonly pan: Pan }
  | { readonly type: 'lead'; readonly pan: Pan };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gemein', min: 1, text: (n, c) => `${n} lässt ${c} fremde Schalen kippen.` },
  { kind: 'top', stat: 'gierig', min: 1, text: (n, c) => `${n} überlädt sich ${c}× selbst.` },
  { kind: 'top', stat: 'kg', min: 20, text: (n, c) => `${n} schleppt ${c} kg durch die Gegend.` },
];

export const panKg = ({ loads }: Pan) => loads.reduce((sum, { kg }) => sum + kg, 0);

export class WaageLogic extends MatchRules<'gemein' | 'gierig' | 'kg'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly carriers: Carrier[];
  readonly pans: Pan[];
  /** Liegen am Boden. */
  loads: Load[] = [];
  lowest: Pan | null = null;
  private serial = 0;
  private spawnAt = 0;
  private earned = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    // Zu zweit sitzt man sich gegenüber.
    const seats = slots.length === 2 ? [0, 2] : [0, 1, 2, 3];
    this.pans = [0, 1, 2, 3].map((index) => {
      const at = polar((index / 4) * Math.PI * 2 + Math.PI / 4, WAAGE_RULES.arm);
      return { ...at, index, owner: slots[seats.indexOf(index)] ?? null, loads: [], dumpAt: null };
    });
    this.carriers = slots.map((slot, n) => {
      const at = polar(((seats[n] ?? n) / 4) * Math.PI * 2 + Math.PI / 4, 5);
      return { ...createWalker(at.x, at.z), vx: 0, vz: 0, slot, carries: null, emptyUntil: 0 };
    });
    for (let n = 0; n < slots.length * 2; n++) this.spawn();
  }

  carrier(slot: Slot): Carrier | undefined {
    return this.carriers.find((who) => who.slot === slot);
  }

  ownPan(slot: Slot): Pan | undefined {
    return this.pans.find(({ owner }) => owner === slot);
  }

  /** Wie weit eine Schale tiefer hängt als die anderen (kg über deren Schnitt). */
  tilt(pan: Pan, extra = 0): number {
    const others = this.pans.filter((other) => other !== pan);
    return (
      panKg(pan) + extra - others.reduce((sum, other) => sum + panKg(other), 0) / others.length
    );
  }

  /** Schale in Reichweite. */
  nearPan(who: Point): Pan | null {
    const near = this.pans
      .map((pan) => ({ pan, gap: Math.hypot(pan.x - who.x, pan.z - who.z) }))
      .sort((a, b) => a.gap - b.gap)[0];
    return near && near.gap <= WAAGE_RULES.reach ? near.pan : null;
  }

  setStick(slot: Slot, x: number, y: number): null {
    const who = this.carrier(slot);
    if (who) setWalkerStick(who, x, y);
    return null;
  }

  put(slot: Slot): WaageEvent | null {
    const who = this.carrier(slot);
    const pan = who && this.nearPan(who);
    if (!who?.carries || !pan || this.finished) return null;
    const R = WAAGE_RULES;
    const { carries } = who;
    pan.loads.push(carries);
    who.carries = null;
    who.emptyUntil = this.clock.time + R.dropRestS;
    this.tally.count(slot, 'kg', carries.kg);
    const old = pan.loads.length > R.room ? pan.loads.shift() : null;
    if (old) this.scatter([old]);
    if (pan.dumpAt === null && this.tilt(pan) > R.limit) {
      pan.dumpAt = this.clock.time + R.warnS;
      this.tally.count(slot, pan.owner === slot ? 'gierig' : 'gemein');
    }
    return { type: 'put', slot, pan, kg: carries.kg };
  }

  step(dt: number): WaageEvent[] {
    if (this.finished) return [];
    const events: WaageEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const who of this.carriers) this.walk(who, dt, events);
    for (const pan of this.pans) {
      if (pan.dumpAt === null) continue;
      if (this.tilt(pan) <= WAAGE_RULES.limit) {
        // Gegengewicht kam rechtzeitig.
        pan.dumpAt = null;
      } else if (now >= pan.dumpAt) {
        pan.dumpAt = null;
        this.scatter(pan.loads);
        pan.loads = [];
        if (pan.owner) this.spill(pan.owner);
        events.push({ type: 'dump', pan });
      } else if (pan.dumpAt - now > WAAGE_RULES.warnS - dt * 1.5) {
        events.push({ type: 'warn', pan });
      }
    }
    this.pay(dt, events);
    if (now >= this.spawnAt && this.loads.length < this.slots.length * WAAGE_RULES.loose) {
      this.spawn();
      this.spawnAt = now + WAAGE_RULES.spawnS;
    }
    return events;
  }

  private spill(slot: Slot): void {
    const left = Math.max(0, (this.earned.get(slot) ?? 0) - WAAGE_RULES.mess);
    this.earned.set(slot, left);
    this.board.set(slot, Math.floor(left));
  }

  private pay(dt: number, events: WaageEvent[]): void {
    const [first, second] = [...this.pans].sort((a, b) => panKg(b) - panKg(a));
    const lowest = first && second && panKg(first) > panKg(second) ? first : null;
    if (lowest && lowest !== this.lowest) events.push({ type: 'lead', pan: lowest });
    this.lowest = lowest;
    for (const [rank, pan] of [first, second].entries()) {
      if (!pan?.owner || panKg(pan) === 0) continue;
      const { owner } = pan;
      const sum = (this.earned.get(owner) ?? 0) + (WAAGE_RULES.pay[rank] ?? 0) * dt;
      this.earned.set(owner, sum);
      if (Math.floor(sum) <= this.board.get(owner)) continue;
      this.board.set(owner, Math.floor(sum));
      events.push({ type: 'point', slot: owner, pan });
    }
  }

  private walk(who: Carrier, dt: number, events: WaageEvent[]): void {
    const R = WAAGE_RULES;
    slideWalker(who, dt, R, AREA);
    // Nur die Säule in der Mitte steht im Weg, unter den Schalen kommt man durch.
    const gap = Math.hypot(who.x, who.z) || 1e-6;
    if (gap < R.post + R.body) {
      who.x *= (R.post + R.body) / gap;
      who.z *= (R.post + R.body) / gap;
    }
    if (who.carries || this.clock.time < who.emptyUntil) return;
    const load = this.loads.find((it) => Math.hypot(it.x - who.x, it.z - who.z) < R.grabR);
    if (!load) return;
    this.loads = this.loads.filter((it) => it !== load);
    who.carries = load;
    events.push({ type: 'grab', slot: who.slot });
  }

  /** Heruntergefallenes kullert irgendwohin, nicht dem Nächsten vor die Füße. */
  private scatter(loads: readonly Load[]): void {
    for (const load of loads) this.loads.push({ ...load, ...this.spot() });
  }

  /** Zwischen zwei Schalen, damit niemand einen kürzeren Weg hat. */
  private spot(): Point {
    const way = (this.rng.int(0, 3) / 4) * Math.PI * 2 + (this.rng.next() - 0.5) * 0.5;
    return polar(way, 2.2 + this.rng.next() * 3.4);
  }

  private spawn(): void {
    const roll = this.rng.next();
    this.loads.push({
      ...this.spot(),
      id: this.serial++,
      kg: roll < 0.4 ? 1 : roll < 0.78 ? 2 : 3,
    });
  }
}
