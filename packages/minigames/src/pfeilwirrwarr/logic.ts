/**
 * Logik von Pfeilwirrwarr (rein, MG-147): Ein großer Pfeil zeigt, welche Seite des Floßes trocken
 * bleibt, ein roter zeigt genau auf die falsche. Entschieden wird für alle zugleich, wenn die Welle
 * kommt: kein Wettrennen, sondern ein Fenster, das mit jeder Welle kürzer wird.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

/** Richtungen im Uhrzeigersinn, von der Kamera aus gesehen (z = weg von ihr). */
export const WAYS = [
  { x: 0, z: 1 },
  { x: 1, z: 0 },
  { x: 0, z: -1 },
  { x: -1, z: 0 },
] as const;

export const PFEIL_RULES = {
  waves: 24,
  leadS: 0.8,
  /** Fenster der ersten und der letzten Welle (s) und Pause nach jeder Welle. */
  window: [1.9, 1],
  splashS: 0.62,
  /** Rote Pfeile ab dieser Welle, und wie oft; kleine Ablenker ab dieser Welle. */
  redFrom: 3,
  red: 0.42,
  noiseFrom: 6,
  noise: 0.7,
  deadzone: 0.4,
  /** Ab so vielen trockenen Wellen in Folge gibt es einen Punkt mehr. */
  streak: 3,
  /** Die letzten Wellen zählen doppelt. */
  doubleFrom: 16,
} as const;
const R = PFEIL_RULES;

export interface Sailor {
  readonly slot: Slot;
  /** Seite, auf der die Figur steht (Nummer aus `WAYS`), `null` = Mitte. */
  side: number | null;
  /** Letzte Welle: trocken geblieben? */
  dry: boolean | null;
  streak: number;
}

export type PfeilEvent =
  | { readonly type: 'arrow' }
  | { readonly type: 'splash' }
  | { readonly type: 'hop'; readonly slot: Slot }
  | { readonly type: 'dry' | 'wet'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'serie',
    min: 5,
    text: (name, n) => `${name} bleibt ${n} Wellen am Stück trocken.`,
  },
  { kind: 'top', stat: 'rot', min: 3, text: (name, n) => `${name} fällt ${n}× auf Rot herein.` },
  { kind: 'top', stat: 'nass', min: 6, text: (name) => `${name} braucht dringend ein Handtuch.` },
];

export class PfeilLogic extends MatchRules<'serie' | 'rot' | 'nass'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly sailors: Sailor[];
  /** Laufende Welle ab 0 (−1 = Vorlauf). */
  wave = -1;
  phase: 'pause' | 'pfeil' = 'pause';
  /** Wohin der große Pfeil zeigt, ob er rot ist und wohin die kleinen zeigen. */
  arrow = 0;
  red = false;
  decoys: readonly number[] = [];
  private from = 0;
  private until: number = R.leadS;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.sailors = slots.map((slot) => ({ slot, side: null, dry: null, streak: 0 }));
  }

  override get finished(): boolean {
    return this.wave >= R.waves || super.finished;
  }

  get factor(): number {
    return this.wave >= R.doubleFrom ? 2 : 1;
  }

  /** Seite, die trocken bleibt. */
  get safe(): number {
    return this.red ? (this.arrow + 2) % WAYS.length : this.arrow;
  }

  /** Anteil des Fensters bzw. der Pause, 0–1. */
  get share(): number {
    return Math.min(1, (this.clock.time - this.from) / (this.until - this.from));
  }

  windowS(wave: number): number {
    const [first, last] = R.window;
    return first + (last - first) * Math.min(1, wave / (R.waves * 0.8));
  }

  sailor(slot: Slot): Sailor | undefined {
    return this.sailors.find((sailor) => sailor.slot === slot);
  }

  /** Stick: Die Figur springt sofort auf diese Seite und darf sich bis zur Welle umentscheiden. */
  point(slot: Slot, x: number, y: number): PfeilEvent | null {
    const sailor = this.sailor(slot);
    if (!sailor || this.phase !== 'pfeil' || Math.hypot(x, y) < R.deadzone) return null;
    const side = Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 0 : 2;
    if (side === sailor.side) return null;
    sailor.side = side;
    return { type: 'hop', slot };
  }

  step(dt: number): PfeilEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now < this.until) return [];
    this.from = now;
    if (this.phase === 'pfeil') {
      this.phase = 'pause';
      this.until = now + R.splashS;
      return [{ type: 'splash' }, ...this.solve()];
    }
    this.wave++;
    if (this.wave >= R.waves) return [];
    this.phase = 'pfeil';
    this.until = now + this.windowS(this.wave);
    this.draw();
    return [{ type: 'arrow' }];
  }

  private draw(): void {
    const { rng } = this;
    this.arrow = (this.arrow + 1 + Math.floor(rng.next() * (WAYS.length - 0.01))) % WAYS.length;
    this.red = this.wave >= R.redFrom && rng.next() < R.red;
    const noisy = this.wave >= R.noiseFrom && rng.next() < R.noise;
    // Meist zeigen alle kleinen in dieselbe falsche Richtung, das lenkt am stärksten ab.
    const wrong = (this.arrow + 1 + Math.floor(rng.next() * 3)) % WAYS.length;
    this.decoys = noisy
      ? Array.from({ length: 6 }, () => (rng.next() < 0.8 ? wrong : Math.floor(rng.next() * 4)))
      : [];
    for (const sailor of this.sailors) Object.assign(sailor, { side: null, dry: null });
  }

  private solve(): PfeilEvent[] {
    return this.sailors.map((sailor) => {
      const { side, slot } = sailor;
      sailor.dry = side === this.safe;
      if (sailor.dry) {
        sailor.streak++;
        this.tally.peak(slot, 'serie', sailor.streak);
        this.board.add(slot, (sailor.streak >= R.streak ? 2 : 1) * this.factor);
        return { type: 'dry', slot };
      }
      sailor.streak = 0;
      this.tally.count(slot, 'nass');
      if (this.red && side === this.arrow) this.tally.count(slot, 'rot');
      return { type: 'wet', slot };
    });
  }
}
