/**
 * Logik von Schafe zählen (rein, MG-141): Eine Herde rennt auf vier Bahnen über den Zaun, Wölfe
 * laufen mit und zählen nicht. Danach stellt jeder geheim seine Zahl ein. Punkte gibt es für die
 * Nähe, gemessen an der Größe der Herde, und wer am dichtesten dran ist, bekommt etwas extra.
 */
import {
  MatchRules,
  NumberDial,
  RecallRounds,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, MinigameSecret, Slot } from '@chaos-party/minigame-sdk';

/** Herden je Runde: von … bis Schafe, Wölfe dazu, und so lange dauert der Durchzug (s). */
export const HERDS = [
  { sheep: [6, 9], wolves: 1, s: 4.2 },
  { sheep: [9, 14], wolves: 2, s: 4.6 },
  { sheep: [13, 19], wolves: 3, s: 5 },
  { sheep: [17, 25], wolves: 5, s: 5.5 },
  { sheep: [21, 32], wolves: 7, s: 6 },
] as const;

export const SCHAFE_RULES = {
  lanes: 4,
  /** Halbe Länge einer Bahn (m) und Tempo der Herde (m/s, von … bis). */
  half: 7,
  speed: [6.4, 8.4],
  /** Mindestabstand zweier Tiere auf einer Bahn (s). */
  gapS: 0.24,
  askS: 4.6,
  /** Haben alle festgelegt, geht es nach dieser Zeit weiter. */
  hurryS: 0.4,
  solveS: 2.1,
  /** Punkte für die genaue Zahl und Abzug je Prozent daneben. */
  points: 10,
  perPercent: 0.3,
  /** Extra für den, der am dichtesten dran ist. */
  closest: 2,
  /** So viel Mal zählt jede Runde. */
  factors: [1, 1, 2, 3, 4],
  dial: { min: 0, max: 45, start: 12 },
} as const;
const R = SCHAFE_RULES;

export interface Animal {
  readonly id: number;
  readonly wolf: boolean;
  readonly lane: number;
  readonly startS: number;
  readonly speed: number;
}

export interface Guess {
  readonly slot: Slot;
  readonly value: number;
  readonly gain: number;
  readonly closest: boolean;
}

export type SchafeEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'jump'; readonly animal: Animal }
  | { readonly type: 'locked'; readonly slot: Slot }
  | { readonly type: 'result'; readonly guess: Guess };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'genau', text: (name, n) => `${name} zählt ${n}× haargenau richtig.` },
  { kind: 'top', stat: 'wolf', min: 2, text: (name, n) => `${name} zählt ${n}× die Wölfe mit.` },
  { kind: 'top', stat: 'schlaf', min: 2, text: (name) => `${name} ist beim Zählen eingenickt.` },
];

export class SchafeLogic extends MatchRules<'genau' | 'wolf' | 'schlaf'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly dials: NumberDial[];
  readonly rounds = new RecallRounds({
    rounds: HERDS.length,
    leadS: 0.4,
    showS: (round) => this.drive(round),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  herd: Animal[] = [];
  guesses: Guess[] = [];
  private jumped = new Set<number>();
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.dials = slots.map((slot) => new NumberDial(slot, R.dial.min, R.dial.max, R.dial.start));
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  get sheep(): number {
    return this.herd.filter(({ wolf }) => !wolf).length;
  }

  get factor(): number {
    return R.factors[this.rounds.round] ?? 1;
  }

  dial(slot: Slot): NumberDial | undefined {
    return this.dials.find((dial) => dial.slot === slot);
  }

  turn(slot: Slot, x: number, y: number): void {
    this.dial(slot)?.turn(x, y);
  }

  lock(slot: Slot, option?: string): SchafeEvent | null {
    const dial = this.dial(slot);
    if (!dial || this.rounds.phase !== 'fragen') return null;
    const done = option === undefined ? dial.lock() : dial.choose(option);
    if (!done) return null;
    if (this.dials.every(({ locked }) => locked)) this.rounds.hurry(this.clock.time, R.hurryS);
    return { type: 'locked', slot };
  }

  secretOf(slot: Slot): MinigameSecret | null {
    const { phase, round } = this.rounds;
    const dial = this.dial(slot);
    if (!dial || (phase !== 'fragen' && phase !== 'loesen')) return null;
    const label = (value: number) => (value === 1 ? '1 Schaf' : `${String(value)} Schafe`);
    const prompt = `Herde ${String(round + 1)}: Wie viele?`;
    return dial.secret({ prompt, icon: '🐑', label }, phase === 'fragen');
  }

  /** Lage auf der Bahn: +half hinten, 0 am Zaun, −half vorn; `null` = nicht im Bild. */
  zOf(animal: Animal): number | null {
    if (this.rounds.phase !== 'zeigen') return null;
    const t = this.rounds.since(this.clock.time) - animal.startS;
    const z = R.half - t * animal.speed;
    return t < 0 || z < -R.half ? null : z;
  }

  step(dt: number): SchafeEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: SchafeEvent[] = [];
    const phase = this.rounds.poll(now);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'fragen') for (const dial of this.dials) dial.reset(R.dial.start);
    if (phase === 'loesen') events.push(...this.solve());
    if (this.rounds.phase === 'fragen') for (const dial of this.dials) dial.step(dt);
    if (this.rounds.phase === 'zeigen') {
      for (const animal of this.herd) {
        const z = this.zOf(animal);
        if (z === null || z > 0 || this.jumped.has(animal.id)) continue;
        this.jumped.add(animal.id);
        events.push({ type: 'jump', animal });
      }
    }
    return events;
  }

  private drive(round: number): number {
    const { rng } = this;
    const plan = HERDS[round] ?? HERDS[0];
    const [low, high] = plan.sheep;
    const sheep = low + Math.floor(rng.next() * (high - low + 1));
    const all = Array.from({ length: sheep + plan.wolves }, (_, n) => n >= sheep);
    for (let n = all.length - 1; n > 0; n--) {
      const m = Math.floor(rng.next() * (n + 1));
      [all[n], all[m]] = [all[m] ?? false, all[n] ?? false];
    }
    // Eine Bahn hat ein Tempo, damit sich niemand überholt.
    const speeds = Array.from({ length: R.lanes }, () => {
      return R.speed[0] + rng.next() * (R.speed[1] - R.speed[0]);
    });
    const lastStart = plan.s - (R.half * 2) / R.speed[0] - 0.3;
    const free = speeds.map(() => 0);
    this.jumped.clear();
    this.guesses = [];
    this.herd = all.map((wolf, n) => {
      const wish = (n / all.length) * lastStart + (rng.next() - 0.5) * 0.3;
      // Die Bahn, die am längsten leer ist, manchmal auch irgendeine.
      const calm = free.indexOf(Math.min(...free));
      const any = Math.floor(rng.next() * R.lanes);
      const lane = (free[any] ?? 0) <= wish ? any : calm;
      const startS = Math.max(0, wish, free[lane] ?? 0);
      free[lane] = startS + R.gapS;
      return { id: this.serial++, wolf, lane, startS, speed: speeds[lane] ?? R.speed[0] };
    });
    return plan.s;
  }

  private solve(): SchafeEvent[] {
    const { sheep } = this;
    const all = this.herd.length;
    const gaps = this.dials.map(({ value }) => Math.abs(value - sheep));
    const best = Math.min(...gaps);
    this.guesses = this.dials.map(({ slot, value }, index) => {
      const gap = gaps[index] ?? 0;
      const near = Math.max(0, Math.round(R.points - (gap / sheep) * 100 * R.perPercent));
      const closest = gap === best && near > 0;
      const gain = (near + (closest ? R.closest : 0)) * this.factor;
      this.board.add(slot, gain);
      if (gap === 0) this.tally.count(slot, 'genau');
      else if (Math.abs(value - all) < gap) this.tally.count(slot, 'wolf');
      if (near === 0) this.tally.count(slot, 'schlaf');
      return { slot, value, gain, closest };
    });
    return this.guesses.map((guess) => ({ type: 'result', guess }));
  }
}
