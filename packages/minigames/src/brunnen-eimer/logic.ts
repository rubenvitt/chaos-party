/**
 * Logik von Brunnen-Eimer (rein, MG-108): Jeder hat Brunnen, Eimer und Fass für sich. Der Eimer füllt
 * sich unten von selbst, jeder Dreh hebt ihn und spannt das Seil, umso mehr, je voller er ist. Die
 * Spannung lässt mit der Zeit nach. Wer sein Fass zuerst voll hat, beendet das Spiel.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BRUNNEN_RULES = {
  /** So viel Liter fasst der Eimer, das Fass und so schnell läuft es unten hinein. */
  bucket: 10,
  barrel: 46,
  fillRate: 3.4,
  /** Der leere Eimer sinkt von selbst (Tiefe 1 = Wasser, 0 = oben). */
  sinkS: 0.75,
  pull: 0.1,
  pullWaitS: 0.09,
  /** Spannung je Dreh: Grundwert und Zuschlag bei vollem Eimer. */
  strain: [0.045, 0.2],
  /** Die Spannung lässt je Sekunde so viel nach. */
  relax: 0.42,
  /** Ab hier knarzt das Seil und kann bei jedem Dreh reißen, bei 1 reißt es sicher. */
  creak: 0.72,
  risk: 0.3,
  tip: 2,
  tipRelief: 0.22,
  tipWaitS: 0.22,
  knotS: 2.2,
  pourS: 0.55,
  finaleS: 10,
} as const;
const R = BRUNNEN_RULES;

export interface Well {
  readonly slot: Slot;
  /** 0 = am Fass, 1 = im Wasser. */
  depth: number;
  water: number;
  strain: number;
  state: 'sinkt' | 'zieht' | 'giesst' | 'gerissen';
  readyAt: number;
  pullAt: number;
  tipAt: number;
  /** Zahl der Kurbeldrehungen (Bild). */
  turns: number;
  /** Letztes Gießen, für das Fass im Bild. */
  poured: number;
}

export type BrunnenEvent =
  | { readonly type: 'pull' | 'creak' | 'tip' | 'dip'; readonly well: Well }
  | { readonly type: 'snap'; readonly well: Well; readonly lost: number }
  | { readonly type: 'pour'; readonly well: Well; readonly litres: number }
  | { readonly type: 'full'; readonly well: Well };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'riss', min: 2, text: (name, n) => `${name} zerreißt ${n} Seile.` },
  { kind: 'top', stat: 'voll', min: 2, text: (name, n) => `${name} hebt ${n}× randvoll hoch.` },
  { kind: 'top', stat: 'kipp', min: 3, text: (name) => `${name} gießt lieber die Blumen.` },
];

export class BrunnenLogic extends MatchRules<'riss' | 'voll' | 'kipp'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly wells: Well[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.wells = slots.map((slot) => {
      const waits = { readyAt: 0, pullAt: 0, tipAt: 0, turns: 0, poured: 0 };
      return { slot, depth: 0.2, water: 0, strain: 0, state: 'sinkt', ...waits };
    });
  }

  /** Das erste volle Fass beendet das Spiel. */
  override get finished(): boolean {
    return super.finished || this.wells.some(({ slot }) => this.board.get(slot) >= R.barrel);
  }

  well(slot: Slot): Well | undefined {
    return this.wells.find((well) => well.slot === slot);
  }

  /** Spannung, die der nächste Dreh dazugibt. */
  strainOf(water: number): number {
    const [base, load] = R.strain;
    return base + load * (water / R.bucket) ** 1.4;
  }

  pull(slot: Slot): BrunnenEvent | null {
    const well = this.well(slot);
    const now = this.clock.time;
    if (!well || this.finished || now < well.pullAt) return null;
    if (well.state !== 'zieht') return null;
    well.pullAt = now + R.pullWaitS;
    well.turns++;
    well.depth = Math.max(0, well.depth - R.pull);
    well.strain += this.strainOf(well.water);
    const over = (well.strain - R.creak) / (1 - R.creak);
    if (over >= 1 || (over > 0 && this.rng.next() < over * R.risk)) {
      const lost = Math.floor(well.water);
      Object.assign(well, { state: 'gerissen', water: 0, readyAt: now + R.knotS });
      this.tally.count(slot, 'riss');
      return { type: 'snap', well, lost };
    }
    if (well.depth > 0) return { type: over > 0 ? 'creak' : 'pull', well };
    return this.pour(well, now);
  }

  tip(slot: Slot): BrunnenEvent | null {
    const well = this.well(slot);
    const now = this.clock.time;
    if (well?.state !== 'zieht' || this.finished || now < well.tipAt || well.water <= 0)
      return null;
    well.tipAt = now + R.tipWaitS;
    well.water = Math.max(0, well.water - R.tip);
    well.strain = Math.max(0, well.strain - R.tipRelief);
    this.tally.count(slot, 'kipp');
    return { type: 'tip', well };
  }

  step(dt: number): BrunnenEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BrunnenEvent[] = [];
    for (const well of this.wells) {
      well.strain = Math.max(0, well.strain - R.relax * dt);
      if (well.state === 'zieht') {
        // Nur wer im Wasser hängt, wird voller.
        if (well.depth >= 1) well.water = Math.min(R.bucket, well.water + R.fillRate * dt);
        continue;
      }
      if (well.state === 'sinkt') {
        well.depth = Math.min(1, well.depth + dt / R.sinkS);
        if (well.depth < 1) continue;
        well.state = 'zieht';
        events.push({ type: 'dip', well });
        continue;
      }
      if (now < well.readyAt) continue;
      Object.assign(well, { state: 'sinkt', depth: 0, water: 0, strain: 0 });
    }
    return events;
  }

  private pour(well: Well, now: number): BrunnenEvent {
    const { slot } = well;
    const litres = Math.min(Math.round(well.water), R.barrel - this.board.get(slot));
    if (well.water > R.bucket - 0.5) this.tally.count(slot, 'voll');
    Object.assign(well, { state: 'giesst', water: 0, strain: 0, poured: litres });
    well.readyAt = now + R.pourS;
    this.board.add(slot, litres);
    if (this.board.get(slot) < R.barrel) return { type: 'pour', well, litres };
    return { type: 'full', well };
  }
}
