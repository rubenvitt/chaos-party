/**
 * Logik von Hütchen-Huhn (rein, MG-091): Je Runde liegen ein goldenes, gewöhnliche und ein faules Ei
 * unter Töpfen. Das Huhn tauscht immer zwei Töpfe, von Runde zu Runde schneller. Danach darf man zu
 * den Töpfen laufen. Wer am Ende an einem Topf steht, bekommt seinen Anteil, der Nächste am Topf
 * dazu ein Küken.
 */
import {
  clampToBounds,
  createWalker,
  distance,
  drawSome,
  isMoving,
  MatchRules,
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

const SWAPS = [4, 5, 6, 7, 8] as const;
const SWAP_S = [0.6, 0.53, 0.47, 0.41, 0.36] as const;

export const HUHN_RULES = {
  /** Töpfe je Runde. */
  pots: [4, 4, 5, 5, 5],
  gap: 2.35,
  potZ: 1.3,
  /** So lange sind die Eier zu sehen, bevor gemischt wird. */
  lookS: 1.7,
  runS: 3,
  solveS: 1.7,
  reach: 1.45,
  speed: 4.8,
  points: { gold: 12, ei: 6, faul: -4, leer: 0 },
  chick: 1,
  /** Ab hier (Runde 0 = erste) zählt alles doppelt. */
  doubleFrom: 3,
} as const;
const R = HUHN_RULES;

export type Content = keyof typeof HUHN_RULES.points;

const YARD: Bounds = { kind: 'rect', halfX: 6.2, halfZ: 3 };
/** Vor der Leine: Beim Mischen kommt niemand an die Töpfe. */
const ROPE_Z = -1.8;
const WALK = { speed: R.speed, dashFactor: 1, dashS: 0, dashCooldownS: 0 };
const BUMP = { bodyRadius: 0.45, knockback: 0, stunS: 0 };

export interface Pot {
  readonly id: number;
  readonly content: Content;
  /** Platz in der Reihe. */
  place: number;
}

export interface Runner extends WalkerState {
  readonly slot: Slot;
  /** Punkte der letzten Runde, `null` = stand an keinem Topf. */
  gain: number | null;
  pot: number | null;
}

export interface Swap {
  readonly index: number;
  readonly a: Pot;
  readonly b: Pot;
  readonly at: number;
}

export type HuhnEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'swap' }
  | { readonly type: 'find'; readonly who: Runner; readonly content: Content };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'gold', min: 2, text: (name, n) => `${name} findet ${n}× das Goldei.` },
  { kind: 'top', stat: 'faul', min: 1, text: (name) => `${name} riecht nach faulem Ei.` },
  { kind: 'top', stat: 'geteilt', min: 3, text: (name, n) => `${name} teilt ${n}× die Beute.` },
];

export class HuhnLogic extends MatchRules<'gold' | 'faul' | 'geteilt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly rounds = new RecallRounds({
    rounds: R.pots.length,
    leadS: 0.4,
    showS: (round) => R.lookS + (SWAPS[round] ?? 0) * (SWAP_S[round] ?? 0),
    askS: () => R.runS,
    solveS: R.solveS,
  });
  readonly runners: Runner[];
  pots: Pot[] = [];
  swap: Swap | null = null;
  private swaps = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.runners = slots.map((slot, index) => {
      const x = (index - (slots.length - 1) / 2) * 2.2;
      return { slot, ...createWalker(x, -2.2), gain: null, pot: null };
    });
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  runner(slot: Slot): Runner | undefined {
    return this.runners.find((runner) => runner.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const runner = this.runner(slot);
    if (runner) setWalkerStick(runner, x, y);
  }

  /** Eier sind zu sehen (vor dem Mischen und beim Auflösen). */
  get open(): boolean {
    const { phase } = this.rounds;
    return phase === 'loesen' || (phase === 'zeigen' && !this.shuffling);
  }

  get shuffling(): boolean {
    return this.rounds.phase === 'zeigen' && this.rounds.since(this.clock.time) >= R.lookS;
  }

  spotX(place: number): number {
    return (place - (this.pots.length - 1) / 2) * R.gap;
  }

  /** Wo ein Topf gerade steht; beim Tausch geht einer vorn, einer hinten herum. */
  spot(pot: Pot): { x: number; z: number } {
    const { swap } = this;
    const x = this.spotX(pot.place);
    if (!swap || (pot !== swap.a && pot !== swap.b)) return { x, z: R.potZ };
    const share = Math.min(1, (this.clock.time - swap.at) / this.swapS);
    const to = this.spotX((pot === swap.a ? swap.b : swap.a).place);
    const ease = share * share * (3 - 2 * share);
    const side = pot === swap.a ? -1 : 1;
    return { x: x + (to - x) * ease, z: R.potZ + side * Math.sin(share * Math.PI) * 0.95 };
  }

  /** Dauer eines Tausches in dieser Runde (s). */
  get swapS(): number {
    return SWAP_S[this.rounds.round] ?? 0.4;
  }

  /** Nächster Topf in Reichweite. */
  potAt(at: { readonly x: number; readonly z: number }): Pot | null {
    let best: Pot | null = null;
    let near: number = R.reach;
    for (const pot of this.pots) {
      const gap = distance(at, this.spot(pot));
      if (gap > near) continue;
      near = gap;
      best = pot;
    }
    return best;
  }

  step(dt: number): HuhnEvent[] {
    if (this.finished) return [];
    const { clock, rounds } = this;
    clock.tick(dt);
    const now = clock.time;
    const events: HuhnEvent[] = [];
    const phase = rounds.poll(now);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'zeigen') this.deal();
    if (phase === 'fragen') this.endSwap();
    if (phase === 'loesen') events.push(...this.solve());
    if (this.shuffling) events.push(...this.shuffle(now));
    this.walk(dt, now);
    return events;
  }

  private walk(dt: number, now: number): void {
    if (this.rounds.phase === 'loesen') return;
    const locked = this.rounds.phase === 'zeigen';
    const pots = this.pots.map((pot) => this.spot(pot));
    for (const runner of this.runners) stepWalker(runner, dt, now, WALK, YARD);
    resolveBumps(this.runners, now, BUMP, YARD);
    for (const runner of this.runners) {
      for (const pot of pots) {
        const gap = distance(runner, pot);
        if (gap >= 0.85 || locked) continue;
        const push = (0.85 - gap) / Math.max(gap, 0.01);
        runner.x += (runner.x - pot.x) * push;
        runner.z += (runner.z - pot.z) * push;
      }
      ({ x: runner.x, z: runner.z } = clampToBounds(runner.x, runner.z, YARD));
      // Die Leine schiebt alle sanft zurück, statt sie zu versetzen.
      if (locked && runner.z > ROPE_Z) runner.z = Math.max(ROPE_Z, runner.z - 7 * dt);
    }
  }

  moving(runner: Runner): boolean {
    return isMoving(runner) && this.rounds.phase !== 'loesen';
  }

  private deal(): void {
    const count = R.pots[this.rounds.round] ?? 5;
    const eggs: Content[] = ['gold', 'faul', 'ei', ...(count > 4 ? (['ei'] as const) : [])];
    while (eggs.length < count) eggs.push('leer');
    this.pots = drawSome(eggs, count, this.rng).map((content, place) => ({
      ...{ id: this.rounds.round * 10 + place, content, place },
    }));
    this.swaps = 0;
    for (const runner of this.runners) runner.pot = null;
  }

  private shuffle(now: number): HuhnEvent[] {
    const { swap } = this;
    if (swap && now < swap.at + this.swapS) return [];
    this.endSwap();
    if (this.swaps >= (SWAPS[this.rounds.round] ?? 0)) return [];
    // Nie denselben Tausch zweimal nacheinander, das höbe sich auf.
    let pair: Pot[];
    do pair = drawSome(this.pots, 2, this.rng);
    while (swap && pair.includes(swap.a) && pair.includes(swap.b));
    const [a, b] = pair as [Pot, Pot];
    this.swap = { index: this.swaps++, a, b, at: now };
    return [{ type: 'swap' }];
  }

  private endSwap(): void {
    const { swap } = this;
    if (!swap) return;
    [swap.a.place, swap.b.place] = [swap.b.place, swap.a.place];
    this.swap = null;
  }

  /** In den letzten Runden sind die Eier doppelt so viel wert. */
  get worth(): number {
    return this.rounds.round >= R.doubleFrom ? 2 : 1;
  }

  private solve(): HuhnEvent[] {
    const events: HuhnEvent[] = [];
    for (const runner of this.runners) {
      runner.pot = this.potAt(runner)?.id ?? null;
      runner.gain = null;
    }
    for (const pot of this.pots) {
      const here = this.runners.filter((runner) => runner.pot === pot.id);
      const { content } = pot;
      const points = R.points[content] * this.worth;
      const spot = this.spot(pot);
      const near = [...here].sort((a, b) => distance(a, spot) - distance(b, spot))[0];
      for (const runner of here) {
        const share = points > 0 ? points / here.length : points;
        runner.gain = share + (points > 0 && runner === near ? R.chick : 0);
        this.board.add(runner.slot, runner.gain);
        if (content === 'gold' || content === 'faul') this.tally.count(runner.slot, content);
        if (points > 0 && here.length > 1) this.tally.count(runner.slot, 'geteilt');
        events.push({ type: 'find', who: runner, content });
      }
    }
    return events;
  }
}
