/**
 * Logik von Kanu-Paddel (rein, MG-039): Vier Bahnen mit denselben Strudeln. Ein Schlag links
 * schiebt an und dreht nach rechts, rechts umgekehrt. Aus gleichmäßigem Wechsel wird Fluss, und
 * Fluss macht jeden Schlag stärker. Feste Leitungsverzögerung spielt keine Rolle: Es zählt nur
 * der Abstand zwischen den eigenen Schlägen.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KANU_RULES = {
  /** Länge der Strecke (m) und halbe Bahnbreite. */
  course: 105,
  halfWidth: 1.2,
  /** Schub je Schlag (m/s) ohne und Zuschlag mit vollem Fluss. */
  push: 0.62,
  flowPush: 0.5,
  drag: 0.85,
  /** Drehung je Schlag (rad), Aufrichten je s und Zug der Strömung zur Bahnmitte. */
  turn: 0.24,
  settle: 0.8,
  centre: 0.45,
  maxTurn: 0.95,
  /** Schneller als das ist Platschen (s): kaum Schub (je kürzer, desto weniger), Fluss weg. */
  splashS: 0.2,
  splashPush: 0.14,
  /** So ähnlich müssen zwei Abstände sein, damit Fluss entsteht (s). */
  evenS: 0.16,
  flowGain: 0.22,
  flowLoss: 0.3,
  /** Längste Pause, nach der noch Fluss übrig ist (s). */
  restS: 0.95,
  bank: { keep: 0.35, lockS: 0.5 },
  /** Jedes Kanu, das durch ist, nimmt dem Strudel Kraft (`calm`): Vorneweg ist es am schwersten. */
  whirl: { first: 12, gap: [9, 14], radius: 2, twist: 1.1, calm: 0.55 },
  /** Im Kielwasser der Führung (ab `from` m Rückstand) bremst das Wasser weniger. */
  wake: { from: 1, per: 0.09, max: 0.6 },
} as const;

export type Blade = 'a' | 'b';

export interface Whirlpool {
  readonly at: number;
  /** +1 dreht nach rechts, −1 nach links. */
  readonly spin: 1 | -1;
  /** Restliche Kraft 0–1. */
  power: number;
}

export interface Canoe {
  readonly slot: Slot;
  /** Gefahrene Meter, Versatz in der Bahn (+ = rechts) und Richtung (rad, + = nach rechts). */
  distance: number;
  side: number;
  heading: number;
  speed: number;
  flow: number;
  strokeAt: number;
  blade: Blade;
  gap: number;
  lockedUntil: number;
}

export type KanuEvent =
  | { readonly type: 'stroke'; readonly canoe: Canoe; readonly splash: boolean }
  | { readonly type: 'whirl' | 'bank' | 'finish'; readonly canoe: Canoe };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'flowS', min: 6, text: (name, n) => `${name} gleitet ${n} s im Fluss.` },
  { kind: 'top', stat: 'bank', min: 2, text: (name, n) => `${name} küsst ${n}× das Schilf.` },
  { kind: 'top', stat: 'splash', min: 6, text: (name) => `${name} macht die Enten nass.` },
];

export class KanuLogic extends MatchRules<'bank' | 'splash'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly canoes: Canoe[];
  readonly whirlpools: readonly Whirlpool[];
  winner: Slot | null = null;
  private readonly flowTime = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.canoes = slots.map((slot) => ({
      slot,
      distance: 0,
      side: 0,
      heading: 0,
      speed: 0,
      flow: 0,
      strokeAt: -9,
      blade: 'b',
      gap: 0,
      lockedUntil: 0,
    }));
    const { first, gap } = KANU_RULES.whirl;
    const pools: Whirlpool[] = [];
    for (let at: number = first; at < KANU_RULES.course - 5;) {
      pools.push({ at, spin: rng.next() < 0.5 ? 1 : -1, power: 1 });
      at += gap[0] + rng.next() * (gap[1] - gap[0]);
    }
    this.whirlpools = pools;
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  canoe(slot: Slot): Canoe | undefined {
    return this.canoes.find((canoe) => canoe.slot === slot);
  }

  /** Strudel, in dem ein Kanu gerade steckt. */
  poolOf(canoe: Canoe): Whirlpool | undefined {
    const { radius } = KANU_RULES.whirl;
    return this.whirlpools.find((pool) => Math.abs(pool.at - canoe.distance) < radius);
  }

  paddle(slot: Slot, blade: Blade): KanuEvent | null {
    const canoe = this.canoe(slot);
    const now = this.clock.time;
    if (!canoe || this.finished || now < canoe.lockedUntil) return null;
    const R = KANU_RULES;
    const gap = now - canoe.strokeAt;
    const splash = gap < R.splashS;
    const alternates = blade !== canoe.blade;
    if (splash) canoe.flow = 0;
    else if (alternates && Math.abs(gap - canoe.gap) <= R.evenS)
      canoe.flow = Math.min(1, canoe.flow + R.flowGain);
    else canoe.flow = Math.max(0, canoe.flow - R.flowLoss * (alternates ? 0.5 : 1));
    canoe.gap = gap;
    canoe.strokeAt = now;
    canoe.blade = blade;
    canoe.speed += splash ? (R.splashPush * gap) / R.splashS : R.push + R.flowPush * canoe.flow;
    canoe.heading += (blade === 'a' ? 1 : -1) * R.turn * (splash ? gap : 1);
    if (splash) this.tally.count(slot, 'splash');
    return { type: 'stroke', canoe, splash };
  }

  step(dt: number): KanuEvent[] {
    if (this.finished) return [];
    const events: KanuEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const lead = Math.max(...this.canoes.map((canoe) => canoe.distance));
    for (const canoe of this.canoes) this.drift(canoe, lead, now, dt, events);
    // Wer im selben Schritt weiter ist, war zuerst da.
    const first = [...this.canoes].sort((a, b) => b.distance - a.distance)[0];
    if (first && first.distance >= KANU_RULES.course) {
      this.winner = first.slot;
      events.push({ type: 'finish', canoe: first });
    }
    for (const canoe of this.canoes) {
      const limit = KANU_RULES.course - (canoe.slot === this.winner ? 0 : 1);
      this.board.set(canoe.slot, Math.min(limit, Math.floor(canoe.distance)));
    }
    return events;
  }

  protected override facts(): Readonly<Record<string, (slot: Slot) => number>> {
    return { flowS: (slot) => Math.round(this.flowTime.get(slot) ?? 0) };
  }

  private drift(canoe: Canoe, lead: number, now: number, dt: number, events: KanuEvent[]): void {
    const R = KANU_RULES;
    const before = this.poolOf(canoe);
    if (now - canoe.strokeAt > R.restS) canoe.flow = Math.max(0, canoe.flow - dt);
    if (canoe.flow >= 0.8) this.flowTime.set(canoe.slot, (this.flowTime.get(canoe.slot) ?? 0) + dt);
    const behind = Math.max(0, lead - canoe.distance - R.wake.from);
    const drag = R.drag * (1 - Math.min(R.wake.max, behind * R.wake.per));
    canoe.speed *= Math.exp(-drag * dt);
    canoe.heading *= Math.exp(-R.settle * dt);
    canoe.heading -= canoe.side * R.centre * dt;
    if (before) canoe.heading += before.spin * before.power * R.whirl.twist * dt;
    canoe.heading = Math.max(-R.maxTurn, Math.min(R.maxTurn, canoe.heading));
    canoe.distance += canoe.speed * Math.cos(canoe.heading) * dt;
    canoe.side += canoe.speed * Math.sin(canoe.heading) * dt;
    if (before && !this.poolOf(canoe)) before.power *= R.whirl.calm;
    if (!before && this.poolOf(canoe)) events.push({ type: 'whirl', canoe });
    if (Math.abs(canoe.side) < R.halfWidth) return;
    canoe.side = Math.sign(canoe.side) * (R.halfWidth - 0.12);
    canoe.heading = -Math.sign(canoe.side) * 0.12;
    canoe.speed *= R.bank.keep;
    canoe.flow = 0;
    canoe.lockedUntil = now + R.bank.lockS;
    this.tally.count(canoe.slot, 'bank');
    events.push({ type: 'bank', canoe });
  }
}
