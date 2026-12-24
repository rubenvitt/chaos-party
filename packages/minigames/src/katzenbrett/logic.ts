/**
 * Logik des Katzenbretts (rein, MG-209): Auf jedem Brett über dem Teich schläft eine Katze. A und B
 * neigen das Brett. Springt ein Fisch, lehnt sie sich im Schlaf danach. In der Mitte schnurrt sie
 * doppelt, vom Brett gerutscht ist sie erst mal nass.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KATZEN_RULES = {
  /** Brett: Tempo beim Neigen (je s) und Rutschen bei voller Neigung. */
  turn: 3.6,
  slide: 2.8,
  damping: 1.7,
  /** Je weiter außen sie liegt, desto mehr zieht es sie weiter. */
  weight: 0.35,
  middle: 0.32,
  payEdge: 0.5,
  payMiddle: 1.5,
  /** Fische: erster, Abstand am Anfang und am Ende, Blubbern, Sprung, Zug. */
  firstS: 2.2,
  everyS: [3, 1.9],
  bubbleS: 0.9,
  jumpS: 0.9,
  lure: [2.4, 4.6],
  wetS: 2.6,
  /** Umdrehen im Schlaf: Pause und Schubs. */
  turnS: [2.5, 6],
  nudge: 1.5,
} as const;

export interface Cat {
  readonly slot: Slot;
  /** Neigung des Bretts (−1 links unten … 1 rechts unten). */
  tilt: number;
  left: boolean;
  right: boolean;
  /** Lage auf dem Brett (±1 = Kante) und Tempo. */
  at: number;
  rate: number;
  wetUntil: number;
  /** Dreht sich dann im Schlaf um. */
  turnsAt: number;
  /** Seit wann sie in der Mitte liegt. */
  calmFrom: number | null;
}

export interface Fish {
  readonly side: 1 | -1;
  readonly jumpsAt: number;
  readonly lure: number;
}

export type KatzenEvent =
  | { readonly type: 'bubbles' | 'jump'; readonly side: 1 | -1 }
  | { readonly type: 'splash'; readonly slot: Slot; readonly side: 1 | -1 }
  | { readonly type: 'back' | 'purr' | 'turn'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'nass', min: 2, text: (n, c) => `${n} badet die Katze ${c}×.` },
  { kind: 'top', stat: 'traum', min: 6, text: (n, c) => `Bei ${n} schläft sie ${c} s ungestört.` },
];

export class KatzenLogic extends MatchRules<'nass' | 'traum'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cats: Cat[];
  fish: Fish | null = null;
  private jumped = false;
  private fishAt: number = KATZEN_RULES.firstS;
  private earned = new Map<Slot, number>();

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.cats = slots.map((slot) => ({
      slot,
      ...{ tilt: 0, left: false, right: false, at: 0, rate: 0, wetUntil: 0 },
      turnsAt: 2 + rng.next() * 3,
      calmFrom: null,
    }));
  }

  cat(slot: Slot): Cat | undefined {
    return this.cats.find((cat) => cat.slot === slot);
  }

  press(slot: Slot, button: 'a' | 'b', down: boolean): null {
    const cat = this.cat(slot);
    if (cat) cat[button === 'a' ? 'left' : 'right'] = down;
    return null;
  }

  /** Wie stark der Fisch gerade zieht (mit Vorzeichen). */
  get pull(): number {
    const { fish } = this;
    const now = this.clock.time;
    if (!fish || now < fish.jumpsAt) return 0;
    return fish.side * fish.lure * Math.sin(((now - fish.jumpsAt) / KATZEN_RULES.jumpS) * Math.PI);
  }

  step(dt: number): KatzenEvent[] {
    if (this.finished) return [];
    const events: KatzenEvent[] = [];
    this.clock.tick(dt);
    this.splashing(events);
    for (const cat of this.cats) this.slide(cat, dt, events);
    return events;
  }

  private splashing(events: KatzenEvent[]): void {
    const R = KATZEN_RULES;
    const now = this.clock.time;
    const ramp = (pair: readonly [number, number]) =>
      pair[0] + (pair[1] - pair[0]) * Math.min(1, now / 40);
    const { fish } = this;
    if (fish) {
      if (!this.jumped && now >= fish.jumpsAt) {
        this.jumped = true;
        events.push({ type: 'jump', side: fish.side });
      }
      if (now >= fish.jumpsAt + R.jumpS) this.fish = null;
      return;
    }
    if (now < this.fishAt) return;
    const side = this.rng.next() < 0.5 ? -1 : 1;
    const lure = ramp(R.lure) * (0.8 + this.rng.next() * 0.4);
    this.fish = { side, jumpsAt: now + R.bubbleS, lure };
    this.jumped = false;
    this.fishAt = now + ramp(R.everyS) * (0.85 + this.rng.next() * 0.3);
    events.push({ type: 'bubbles', side });
  }

  private slide(cat: Cat, dt: number, events: KatzenEvent[]): void {
    const R = KATZEN_RULES;
    const now = this.clock.time;
    const want = (cat.right ? 1 : 0) - (cat.left ? 1 : 0);
    const turn = R.turn * dt;
    cat.tilt += Math.max(-turn, Math.min(turn, want - cat.tilt));
    if (cat.wetUntil > 0) {
      if (now < cat.wetUntil) return;
      Object.assign(cat, { wetUntil: 0, at: 0, rate: 0, calmFrom: null });
      events.push({ type: 'back', slot: cat.slot });
    }
    if (now >= cat.turnsAt) {
      cat.rate += (this.rng.next() < 0.5 ? -1 : 1) * R.nudge * (0.6 + this.rng.next() * 0.4);
      cat.turnsAt = now + R.turnS[0] + this.rng.next() * (R.turnS[1] - R.turnS[0]);
      events.push({ type: 'turn', slot: cat.slot });
    }
    const push = cat.tilt * R.slide + this.pull + cat.at * R.weight;
    cat.rate += (push - cat.rate * R.damping) * dt;
    cat.at += cat.rate * dt;
    if (Math.abs(cat.at) >= 1) {
      cat.wetUntil = now + R.wetS;
      this.tally.count(cat.slot, 'nass');
      events.push({ type: 'splash', slot: cat.slot, side: cat.at < 0 ? -1 : 1 });
      return;
    }
    const calm = Math.abs(cat.at) < R.middle;
    cat.calmFrom = calm ? (cat.calmFrom ?? now) : null;
    if (cat.calmFrom !== null) this.tally.peak(cat.slot, 'traum', Math.floor(now - cat.calmFrom));
    const sum = (this.earned.get(cat.slot) ?? 0) + (calm ? R.payMiddle : R.payEdge) * dt;
    this.earned.set(cat.slot, sum);
    if (Math.floor(sum) <= this.board.get(cat.slot)) return;
    this.board.set(cat.slot, Math.floor(sum));
    events.push({ type: 'purr', slot: cat.slot });
  }
}
