/**
 * Logik von Ein Liter (rein, MG-149): Alle füllen dasselbe Gefäß, solange sie A halten. Der Pegel
 * steigt je nach Form verschieden schnell, die Skala reicht nur bis zum halben Liter, und nach dem
 * Loslassen läuft der Hahn noch kurz nach. Gewertet wird, wie nah man einem Liter kommt.
 */
import {
  drawSome,
  MatchRules,
  RecallRounds,
  type HighlightRule,
  type RecallPhase,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export interface Vessel {
  readonly name: string;
  /** Halbmesser an den Schnitten von unten nach oben (m im Bild); dazwischen gerade Wände. */
  readonly radii: readonly [number, number, number, number, number];
}

/** Gefäße als Daten; die Maße rechnet `fillHeight` auf einen Liter bei drei Vierteln Höhe um. */
export const VESSELS: readonly Vessel[] = [
  { name: 'Becher', radii: [0.62, 0.66, 0.7, 0.74, 0.78] },
  { name: 'Trichter', radii: [0.16, 0.4, 0.66, 0.92, 1.15] },
  { name: 'Bauchvase', radii: [0.4, 0.95, 1.05, 0.6, 0.45] },
  { name: 'Kolben', radii: [1.1, 0.9, 0.55, 0.3, 0.28] },
  { name: 'Sanduhr', radii: [0.95, 0.55, 0.28, 0.6, 0.98] },
  { name: 'Kelch', radii: [0.3, 0.34, 0.72, 0.98, 1.02] },
];

export const LITER_RULES = {
  rounds: 7,
  showS: 0.8,
  askS: 5,
  solveS: 2.3,
  goal: 1000,
  /** Mehr passt nicht hinein (ml). */
  brim: 1500,
  /** Höhe des Gefäßes (m) und Anteil, bei dem ein Liter steht. */
  height: 2.4,
  goalAt: 0.74,
  /** Marken auf der Skala (ml). */
  marks: [250, 500],
  /** Zufluss (ml/s), je Runde mit einem Faktor von … bis. */
  flow: 330,
  spread: [0.8, 1.3],
  /** So träge geht der Hahn auf und zu (s). */
  valveS: 0.28,
  /** Punkte für einen genauen Liter und Abzug je Milliliter, zu viel zählt schwerer. */
  points: 10,
  perMl: 0.034,
  over: 1.7,
  closest: 2,
  doubleFrom: 5,
} as const;
const R = LITER_RULES;

const SLICES = 4;

function sliceVolume(from: number, to: number, height: number): number {
  return (Math.PI * height * (from * from + from * to + to * to)) / 3;
}

/** Rohes Volumen (m³) bis zum Anteil `share` der Höhe. */
function volumeTo({ radii }: Vessel, share: number): number {
  let sum = 0;
  for (let n = 0; n < SLICES; n++) {
    const part = Math.max(0, Math.min(1, share * SLICES - n));
    const [low = 0, high = 0] = [radii[n], radii[n + 1]];
    sum += sliceVolume(low, low + (high - low) * part, (R.height / SLICES) * part);
  }
  return sum;
}

/** Anteil der Höhe, bis zu dem `ml` Milliliter reichen. */
export function fillHeight(vessel: Vessel, ml: number): number {
  const goal = (volumeTo(vessel, R.goalAt) * ml) / R.goal;
  let [low, high] = [0, 1];
  for (let n = 0; n < 18; n++) {
    const middle = (low + high) / 2;
    if (volumeTo(vessel, middle) < goal) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Halbmesser des Gefäßes auf einem Anteil der Höhe. */
export function radiusAt({ radii }: Vessel, share: number): number {
  const n = Math.min(SLICES - 1, Math.floor(share * SLICES));
  const [low = 0, high = 0] = [radii[n], radii[n + 1]];
  return low + (high - low) * (share * SLICES - n);
}

export interface Glass {
  readonly slot: Slot;
  ml: number;
  holding: boolean;
  /** Offenheit des Hahns, 0 zu, 1 ganz auf. */
  valve: number;
  gain: number;
}

export type LiterEvent =
  | { readonly type: 'phase'; readonly phase: RecallPhase }
  | { readonly type: 'open' | 'brim'; readonly slot: Slot }
  | { readonly type: 'result'; readonly glass: Glass };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'genau', min: 2, text: (name, n) => `${name} trifft ${n}× fast den Liter.` },
  { kind: 'top', stat: 'pfuetze', text: (name) => `${name} setzt den Tisch unter Wasser.` },
  { kind: 'top', stat: 'durst', min: 3, text: (name) => `${name} macht nie richtig voll.` },
];

export class LiterLogic extends MatchRules<'genau' | 'pfuetze' | 'durst'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly glasses: Glass[];
  readonly rounds = new RecallRounds({
    rounds: R.rounds,
    leadS: 0.3,
    showS: (round) => this.setUp(round),
    askS: () => R.askS,
    solveS: R.solveS,
  });
  vessel = 0;
  flow: number = R.flow;
  private readonly order: readonly number[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.glasses = slots.map((slot) => ({ slot, ml: 0, holding: false, valve: 0, gain: 0 }));
    // Zum Warmwerden der Becher, dann jede Form einmal.
    const rest = drawSome(
      VESSELS.map((_, n) => n).filter((n) => n > 0),
      VESSELS.length - 1,
      rng,
    );
    this.order = [0, ...rest];
  }

  override get finished(): boolean {
    return this.rounds.phase === 'ende' || super.finished;
  }

  get factor(): number {
    return this.rounds.round >= R.doubleFrom ? 2 : 1;
  }

  get shape(): Vessel {
    return VESSELS[this.vessel] ?? { name: '', radii: [1, 1, 1, 1, 1] };
  }

  glass(slot: Slot): Glass | undefined {
    return this.glasses.find((glass) => glass.slot === slot);
  }

  hold(slot: Slot, on: boolean): LiterEvent | null {
    const glass = this.glass(slot);
    if (!glass || glass.holding === on) return null;
    glass.holding = on;
    return on && this.rounds.phase === 'fragen' ? { type: 'open', slot } : null;
  }

  step(dt: number): LiterEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const events: LiterEvent[] = [];
    const phase = this.rounds.poll(this.clock.time);
    if (phase) events.push({ type: 'phase', phase });
    if (phase === 'loesen') events.push(...this.solve());
    for (const glass of this.glasses) {
      const open = glass.holding && this.rounds.phase === 'fragen';
      const turn = dt / R.valveS;
      glass.valve = Math.max(0, Math.min(1, glass.valve + (open ? turn : -turn)));
      if (this.rounds.phase !== 'fragen' || glass.ml >= R.brim) continue;
      glass.ml = Math.min(R.brim, glass.ml + this.flow * glass.valve * dt);
      if (glass.ml < R.brim) continue;
      this.tally.count(glass.slot, 'pfuetze');
      events.push({ type: 'brim', slot: glass.slot });
    }
    return events;
  }

  private setUp(round: number): number {
    this.vessel = this.order[round % this.order.length] ?? 0;
    const [low, high] = R.spread;
    this.flow = R.flow * (low + this.rng.next() * (high - low));
    for (const glass of this.glasses) Object.assign(glass, { ml: 0, valve: 0, gain: 0 });
    return R.showS;
  }

  private solve(): LiterEvent[] {
    const gaps = this.glasses.map(({ ml }) => {
      return ml > R.goal ? (ml - R.goal) * R.over : R.goal - ml;
    });
    const best = Math.min(...gaps);
    return this.glasses.map((glass, index) => {
      const gap = gaps[index] ?? R.goal;
      const near = Math.max(0, Math.round(R.points - gap * R.perMl));
      glass.gain = (near + (near > 0 && gap === best ? R.closest : 0)) * this.factor;
      this.board.add(glass.slot, glass.gain);
      if (gap < 40) this.tally.count(glass.slot, 'genau');
      if (glass.ml < R.goal * 0.8) this.tally.count(glass.slot, 'durst');
      return { type: 'result', glass };
    });
  }
}
