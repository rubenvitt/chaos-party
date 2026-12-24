/**
 * Logik von Maulwurf-Beet (rein, MG-041): In allen Beeten tauchen zur selben Zeit gleich viele
 * Maulwürfe auf, nur die Löcher sind verschieden. Bleibt einer zu lange, klaut er ein Radieschen.
 * Der goldene wandert mit jedem Treffer ein Beet weiter, der dritte Treffer holt seine Beute.
 */
import { Deck, MatchRules, SIGNAL_GRACE_S, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BEET_RULES = {
  radishes: 20,
  /** Von Anfang bis Ende: so lange bleibt ein Maulwurf, so oft kommt einer (s). */
  stayS: [2.1, 1.4],
  everyS: [1.2, 0.65],
  maxMoles: 3,
  helmetFromS: 7,
  helmetShare: 0.28,
  helmetExtraS: 0.9,
  goldEveryS: 5,
  goldStayS: 2,
  goldSteals: 4,
  goldHits: 3,
  goldPrize: 5,
  /** Pause nach einem Schlag, länger nach einem Schlag ins Leere. */
  swingS: 0.2,
  missS: 0.6,
  deadzone: 0.4,
} as const;

/** Löcher: Mitte, oben, rechts, unten, links (x, z in Lochabständen). */
export const HOLES = [
  [0, 0],
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

export type MoleKind = 'normal' | 'helm' | 'gold';

export interface Mole {
  readonly id: number;
  readonly kind: MoleKind;
  readonly hole: number;
  readonly bornAt: number;
  readonly stealAt: number;
  hits: number;
}

export interface Bed {
  readonly slot: Slot;
  aim: number;
  moles: Mole[];
  readyAt: number;
  swingAt: number;
}

export interface BeetEvent {
  readonly type: 'up' | 'steal' | 'whack' | 'clonk' | 'flee' | 'prize' | 'miss';
  readonly slot: Slot;
  readonly hole: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'beute', text: (name) => `${name} holt sich die Beute des Goldenen.` },
  { kind: 'top', stat: 'treffer', min: 12, text: (name, n) => `${name} haut ${n}× drauf.` },
  { kind: 'top', stat: 'klau', min: 7, text: (name, n) => `${name} verliert ${n} Radieschen.` },
];

/** Loch, auf das der Stick zeigt (nah an der Mitte = mittleres Loch). */
export function holeOf(x: number, y: number): number {
  if (Math.hypot(x, y) < BEET_RULES.deadzone) return 0;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 2 : 4;
  return y > 0 ? 1 : 3;
}

export class BeetLogic extends MatchRules<'beute' | 'treffer' | 'klau'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly beds: Bed[];
  private readonly visits: Deck<Slot>;
  private nextAt = 0.7;
  private nextGoldAt: number = BEET_RULES.goldEveryS;
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.visits = new Deck(slots, rng);
    this.beds = slots.map((slot) => ({ slot, aim: 0, moles: [], readyAt: 0, swingAt: -1 }));
    for (const slot of slots) this.board.set(slot, BEET_RULES.radishes);
  }

  bed(slot: Slot): Bed | undefined {
    return this.beds.find((bed) => bed.slot === slot);
  }

  setStick(slot: Slot, x: number, y: number): void {
    const bed = this.bed(slot);
    if (bed) bed.aim = holeOf(x, y);
  }

  whack(slot: Slot): BeetEvent | null {
    const bed = this.bed(slot);
    const now = this.clock.time;
    if (!bed || this.finished || now < bed.readyAt) return null;
    const hole = bed.aim;
    const mole = bed.moles.find((entry) => entry.hole === hole);
    bed.swingAt = now;
    bed.readyAt = now + (mole ? BEET_RULES.swingS : BEET_RULES.missS);
    if (!mole) return { type: 'miss', slot, hole };
    mole.hits++;
    if (mole.kind === 'helm' && mole.hits < 2) return { type: 'clonk', slot, hole };
    bed.moles.splice(bed.moles.indexOf(mole), 1);
    this.tally.count(slot, 'treffer');
    if (mole.kind !== 'gold') return { type: 'whack', slot, hole };
    if (mole.hits >= BEET_RULES.goldHits) {
      this.board.add(slot, BEET_RULES.goldPrize);
      this.tally.count(slot, 'beute');
      return { type: 'prize', slot, hole };
    }
    const next = this.beds[(this.beds.indexOf(bed) + 1) % this.beds.length];
    if (next) this.pop(next, 'gold', mole.hits);
    return { type: 'flee', slot, hole };
  }

  step(dt: number): BeetEvent[] {
    if (this.finished) return [];
    const events: BeetEvent[] = [];
    const R = BEET_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.nextAt) {
      this.nextAt = now + this.pace(R.everyS);
      const helmet = now > R.helmetFromS && this.rng.next() < R.helmetShare;
      for (const bed of this.beds) {
        if (bed.moles.length >= R.maxMoles) continue;
        events.push(this.pop(bed, helmet ? 'helm' : 'normal', 0));
      }
    }
    if (now >= this.nextGoldAt) {
      this.nextGoldAt += R.goldEveryS;
      const bed = this.bed(this.visits.draw());
      if (bed) events.push(this.pop(bed, 'gold', 0));
    }
    for (const bed of this.beds) {
      for (const mole of bed.moles.filter((entry) => now >= entry.stealAt + SIGNAL_GRACE_S)) {
        bed.moles.splice(bed.moles.indexOf(mole), 1);
        const wanted = mole.kind === 'gold' ? R.goldSteals : 1;
        const loot = Math.min(wanted, this.board.get(bed.slot));
        this.board.add(bed.slot, -loot);
        this.tally.count(bed.slot, 'klau', loot);
        events.push({ type: 'steal', slot: bed.slot, hole: mole.hole });
      }
    }
    return events;
  }

  /** Wert zwischen Spielanfang und Spielende. */
  private pace([from, to]: readonly [number, number]): number {
    return from + (to - from) * this.clock.progress;
  }

  private pop(bed: Bed, kind: MoleKind, hits: number): BeetEvent {
    const R = BEET_RULES;
    const now = this.clock.time;
    const free = HOLES.map((_, hole) => hole).filter(
      (hole) => !bed.moles.some((mole) => mole.hole === hole),
    );
    const hole = this.rng.pick(free);
    const stay = kind === 'gold' ? R.goldStayS : this.pace(R.stayS);
    const stealAt = now + stay + (kind === 'helm' ? R.helmetExtraS : 0);
    bed.moles.push({ id: this.serial++, kind, hole, bornAt: now, stealAt, hits });
    return { type: 'up', slot: bed.slot, hole };
  }
}
