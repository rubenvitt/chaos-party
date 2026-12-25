/**
 * Logik von Absurde Waage (rein, MG-143): Links und rechts auf einer Wippe liegen Dinge aus der
 * Gewichtstabelle. Jeder steht mit auf der Wippe: Auf der schweren Seite gewinnt er seinen Einsatz,
 * auf der leichten verliert er ihn und fliegt davon. Je weiter außen, desto höher der Einsatz.
 */
import {
  MatchRules,
  RecallRounds,
  setLaneStick,
  stepLane,
  type HighlightRule,
  type LaneWalker,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export interface Thing {
  readonly id: string;
  readonly one: string;
  readonly many: string;
  /** Gewicht eines Stücks (kg), übliche Größenordnung. */
  readonly kg: number;
}

const thing = (id: string, one: string, many: string, kg: number): Thing => ({ id, one, many, kg });

/** Schwere Dinge: Davon liegt immer genau eins auf der Wippe. */
export const HEAVY: readonly Thing[] = [
  thing('elefant', 'Elefant', 'Elefanten', 5000),
  thing('auto', 'Auto', 'Autos', 1400),
  thing('kuh', 'Kuh', 'Kühe', 650),
  thing('klavier', 'Klavier', 'Klaviere', 250),
  thing('sofa', 'Sofa', 'Sofas', 45),
  thing('fahrrad', 'Fahrrad', 'Fahrräder', 14),
];
/** Leichte Dinge: Davon liegt ein Haufen da. */
export const LIGHT: readonly Thing[] = [
  thing('melone', 'Melone', 'Melonen', 4),
  thing('huhn', 'Huhn', 'Hühner', 2),
  thing('banane', 'Banane', 'Bananen', 0.15),
  thing('hamster', 'Hamster', 'Hamster', 0.12),
  thing('ei', 'Ei', 'Eier', 0.06),
  thing('socke', 'Socke', 'Socken', 0.04),
  thing('keks', 'Keks', 'Kekse', 0.01),
];

export const WAAGE_RULES = {
  rounds: 9,
  showS: 0.5,
  askS: 3.7,
  solveS: 2.1,
  /** Halbe Länge, auf der man stehen kann (m), und Lauftempo. */
  halfX: 5,
  speed: 5.4,
  /** Ab diesem Abstand zur Mitte zählt der Einsatz 1, 2, 3. */
  stakes: [0.9, 2.6, 4],
  /** So viel Mal schwerer ist die schwere Seite, am Anfang und am Ende. */
  easy: 3.6,
  hard: 1.35,
  /** Extra, wenn man als Einziger auf der richtigen Seite steht. */
  alone: 3,
  /** So viel Mal zählt jede Runde. */
  factors: [1, 1, 2, 2, 3, 3, 4, 4, 5],
} as const;
const R = WAAGE_RULES;

export interface Load {
  readonly thing: Thing;
  readonly count: number;
  readonly kg: number;
}

export interface Guesser extends LaneWalker {
  readonly slot: Slot;
  /** Seite und Einsatz beim Kippen (0 = stand in der Mitte). */
  side: number;
  stake: number;
  gain: number;
}

export type WaageEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'result'; readonly who: Guesser };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'flug', min: 2, text: (name, n) => `${name} fliegt ${n}× durch die Luft.` },
  {
    kind: 'top',
    stat: 'mutig',
    min: 3,
    text: (name, n) => `${name} setzt ${n}× alles und gewinnt.`,
  },
  { kind: 'top', stat: 'mitte', min: 2, text: (name) => `${name} bleibt lieber in der Mitte.` },
];

/** Auf zwei Stellen gerundet, damit die Zahl auf einen Blick lesbar ist. */
export function roundCount(count: number): number {
  const digits = 10 ** Math.max(0, Math.floor(Math.log10(count)) - 1);
  return Math.max(2, Math.round(count / digits) * digits);
}

/** „Elefant“ oder „42.000 Hamster“. */
export function loadName({ count, thing: { many, one } }: Load): string {
  if (count === 1) return one;
  return `${String(count).replace(/\B(?=(\d{3})+$)/g, '.')} ${many}`;
}

export class WaageLogic extends MatchRules<'flug' | 'mutig' | 'mitte'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly guessers: Guesser[];
  readonly rounds = new RecallRounds({
    rounds: R.rounds,
    leadS: 0.3,
    showS: () => this.setUp(),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  /** Links und rechts. */
  loads: readonly [Load, Load] | null = null;
  private used = new Set<string>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.guessers = slots.map((slot, index) => ({
      slot,
      x: (index - (slots.length - 1) / 2) * 0.4,
      facing: 1,
      stickX: 0,
      side: 0,
      stake: 0,
      gain: 0,
    }));
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  get factor(): number {
    return R.factors[this.rounds.round] ?? 1;
  }

  /** −1 = links ist schwerer, 1 = rechts. */
  get heavier(): -1 | 1 {
    return this.loads && this.loads[0].kg > this.loads[1].kg ? -1 : 1;
  }

  /** Natürlicher Logarithmus des Verhältnisses rechts zu links (für Bots und Tests). */
  get tilt(): number {
    return this.loads ? Math.log(this.loads[1].kg / this.loads[0].kg) : 0;
  }

  guesser(slot: Slot): Guesser | undefined {
    return this.guessers.find((who) => who.slot === slot);
  }

  setStick(slot: Slot, x: number): void {
    const who = this.guesser(slot);
    if (who) setLaneStick(who, x);
  }

  stakeAt(x: number): number {
    return R.stakes.filter((from) => Math.abs(x) >= from).length;
  }

  step(dt: number): WaageEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const events: WaageEvent[] = [];
    const phase = this.rounds.poll(this.clock.time);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'loesen') events.push(...this.solve());
    if (this.rounds.phase === 'loesen') return events;
    for (const who of this.guessers) stepLane(who, dt, R.speed, R.halfX);
    return events;
  }

  private setUp(): number {
    const { rng } = this;
    const progress = this.rounds.round / (R.rounds - 1);
    // Ab der Mitte werden die Vergleiche schräg: schwere Dinge gegen immer kleinere.
    const big = this.fresh(HEAVY.slice(0, progress > 0.5 ? 4 : HEAVY.length));
    const small = this.fresh(
      progress < 0.3 ? LIGHT.slice(0, 4) : LIGHT.slice(progress > 0.6 ? 2 : 0),
    );
    const factor = R.easy + (R.hard - R.easy) * progress;
    const spread = 0.85 + rng.next() * 0.3;
    const ratio = Math.max(1.25, factor * spread);
    const count = roundCount((big.kg / small.kg) * (rng.next() < 0.5 ? ratio : 1 / ratio));
    const one: Load = { thing: big, count: 1, kg: big.kg };
    const heap: Load = { thing: small, count, kg: count * small.kg };
    this.loads = rng.next() < 0.5 ? [one, heap] : [heap, one];
    for (const who of this.guessers) Object.assign(who, { side: 0, stake: 0, gain: 0 });
    return R.showS;
  }

  /** Möglichst etwas, das noch nicht dran war. */
  private fresh(things: readonly Thing[]): Thing {
    const left = things.filter(({ id }) => !this.used.has(id));
    const pick = this.rng.pick(left.length > 0 ? left : things);
    this.used.add(pick.id);
    return pick;
  }

  private solve(): WaageEvent[] {
    for (const who of this.guessers) {
      who.stake = this.stakeAt(who.x);
      who.side = who.stake === 0 ? 0 : Math.sign(who.x);
    }
    const right = this.guessers.filter(({ side }) => side === this.heavier).length;
    return this.guessers.map((who) => {
      const won = who.side === this.heavier;
      const before = this.board.get(who.slot);
      const worth = won ? who.stake + (right === 1 ? R.alone : 0) : -who.stake;
      if (who.stake > 0) this.board.add(who.slot, worth * this.factor);
      who.gain = this.board.get(who.slot) - before;
      if (who.stake === 0) this.tally.count(who.slot, 'mitte');
      else if (!won) this.tally.count(who.slot, 'flug');
      else if (who.stake === R.stakes.length) this.tally.count(who.slot, 'mutig');
      return { type: 'result', who };
    });
  }
}
