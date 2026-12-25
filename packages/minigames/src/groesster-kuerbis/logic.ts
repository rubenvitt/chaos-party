/**
 * Logik von Größter Kürbis (rein, MG-145): Fünf Kürbisse liegen verschieden weit weg. Wer beim
 * Abpfiff bei einem steht, bekommt dessen Preis; stehen mehrere dort, teilen sie ihn. Die großen
 * liegen gern hinten, die kleinen gern vorn, damit das Augenmaß danebenliegt.
 */
import {
  createWalker,
  drawSome,
  MatchRules,
  nearestWithin,
  RecallRounds,
  resolveBumps,
  setWalkerStick,
  stepWalker,
  type Bounds,
  type HighlightRule,
  type RecallPhase,
  type WalkerState,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KUERBIS_RULES = {
  rounds: 6,
  showS: 0.7,
  askS: 5.2,
  solveS: 2.6,
  count: 5,
  /** Durchmesser des größten (m) und Verhältnis zum nächstkleineren, am Anfang und am Ende. */
  biggest: [2.1, 2.5],
  step: [0.8, 0.9],
  /** Preis nach Größe, vom größten an. */
  prizes: [12, 7, 4, 2, 0],
  /** So nah am Rand eines Kürbisses zählt man dazu (m). */
  reach: 0.95,
  /** So viel Mal zählt jede Runde. */
  factors: [1, 1, 2, 3, 4, 5],
  /** Reihen der Kürbisse (m, + = weiter weg) und Breite. */
  rows: [-3.4, -0.8, 1.8, 4.4, 6.4],
  spreadX: 6,
} as const;
const R = KUERBIS_RULES;

export const FIELD: Bounds = { kind: 'rect', halfX: 8, halfZ: 7.6 };
const START_Z = -6.2;
const WALK = { speed: 6, dashFactor: 1, dashS: 0, dashCooldownS: 99 } as const;
const BUMP = { bodyRadius: 0.42, knockback: 0, stunS: 0 } as const;

export interface Pumpkin {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly size: number;
  /** Platz nach Größe, 0 = der größte. */
  readonly rank: number;
}

export interface Farmer extends WalkerState {
  readonly slot: Slot;
  /** Kürbis beim Abpfiff, `null` = stand auf dem leeren Acker. */
  pick: number | null;
  gain: number;
}

export type KuerbisEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'result'; readonly farmer: Farmer };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'groesster', min: 2, text: (name, n) => `${name} hat ${n}× den Größten.` },
  { kind: 'top', stat: 'mini', min: 2, text: (name) => `${name} hat ein Herz für Zierkürbisse.` },
  { kind: 'top', stat: 'geteilt', min: 3, text: (name, n) => `${name} muss ${n}× teilen.` },
];

export class KuerbisLogic extends MatchRules<'groesster' | 'mini' | 'geteilt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly farmers: Farmer[];
  readonly rounds = new RecallRounds({
    rounds: R.rounds,
    leadS: 0.3,
    showS: (round) => this.plant(round),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  pumpkins: Pumpkin[] = [];
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.farmers = slots.map((slot) => ({
      ...createWalker(this.homeX(slot), START_Z),
      slot,
      pick: null,
      gain: 0,
    }));
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  get factor(): number {
    return R.factors[this.rounds.round] ?? 1;
  }

  farmer(slot: Slot): Farmer | undefined {
    return this.farmers.find((farmer) => farmer.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const farmer = this.farmer(slot);
    if (farmer) setWalkerStick(farmer, x, y);
  }

  /** Kürbis, bei dem dieser Punkt gerade zählt. */
  pumpkinAt(at: { readonly x: number; readonly z: number }): Pumpkin | null {
    const near = nearestWithin(this.pumpkins, at, R.biggest[1] / 2 + R.reach);
    if (!near) return null;
    return Math.hypot(near.x - at.x, near.z - at.z) <= near.size / 2 + R.reach ? near : null;
  }

  step(dt: number): KuerbisEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: KuerbisEvent[] = [];
    const phase = this.rounds.poll(now);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'loesen') events.push(...this.solve());
    if (this.rounds.phase === 'loesen') return events;
    for (const farmer of this.farmers) {
      stepWalker(farmer, dt, now, WALK, FIELD);
      for (const { size, x, z } of this.pumpkins) {
        // Um den Kürbis herum, nicht hindurch.
        const [dx, dz] = [farmer.x - x, farmer.z - z];
        const gap = Math.hypot(dx, dz);
        const min = size / 2 + 0.3;
        if (gap >= min || gap === 0) continue;
        farmer.x = x + (dx / gap) * min;
        farmer.z = z + (dz / gap) * min;
      }
    }
    resolveBumps(this.farmers, now, BUMP, FIELD);
    return events;
  }

  private homeX(slot: Slot): number {
    return (this.slots.indexOf(slot) - (this.slots.length - 1) / 2) * 1.6;
  }

  private plant(round: number): number {
    const { rng } = this;
    const progress = round / (R.rounds - 1);
    const ratio = R.step[0] + (R.step[1] - R.step[0]) * progress;
    const biggest = R.biggest[0] + rng.next() * (R.biggest[1] - R.biggest[0]);
    const ranks = Array.from({ length: R.count }, (_, rank) => rank);
    // Meist liegen die großen hinten, in der Hälfte der Runden ist es ausgewürfelt.
    const order = rng.next() < 0.5 ? drawSome(ranks, R.count, rng) : this.bigOnesBack(ranks);
    const lanes = drawSome(ranks, R.count, rng);
    this.pumpkins = order.map((rank, row) => ({
      id: this.serial++,
      rank,
      size: biggest * ratio ** rank,
      x: ((lanes[row] ?? 0) / (R.count - 1) - 0.5) * 2 * R.spreadX + (rng.next() - 0.5) * 0.7,
      z: (R.rows[row] ?? 0) + (rng.next() - 0.5) * 0.7,
    }));
    for (const farmer of this.farmers) {
      Object.assign(farmer, { x: this.homeX(farmer.slot), z: START_Z, heading: 0 });
      Object.assign(farmer, { pick: null, gain: 0 });
    }
    return R.showS;
  }

  /** Kleine vorn, große hinten, mit einem vertauschten Paar. */
  private bigOnesBack(ranks: readonly number[]): number[] {
    const order = [...ranks].reverse();
    const n = Math.floor(this.rng.next() * (order.length - 1));
    [order[n], order[n + 1]] = [order[n + 1] ?? 0, order[n] ?? 0];
    return order;
  }

  private solve(): KuerbisEvent[] {
    for (const farmer of this.farmers) farmer.pick = this.pumpkinAt(farmer)?.id ?? null;
    return this.farmers.map((farmer) => {
      const pumpkin = this.pumpkins.find(({ id }) => id === farmer.pick);
      if (!pumpkin) return { type: 'result', farmer };
      const crowd = this.farmers.filter(({ pick }) => pick === farmer.pick).length;
      farmer.gain = Math.floor(((R.prizes[pumpkin.rank] ?? 0) * this.factor) / crowd);
      this.board.add(farmer.slot, farmer.gain);
      if (pumpkin.rank === 0) this.tally.count(farmer.slot, 'groesster');
      if (pumpkin.rank === R.count - 1) this.tally.count(farmer.slot, 'mini');
      if (crowd > 1) this.tally.count(farmer.slot, 'geteilt');
      return { type: 'result', farmer };
    });
  }
}
