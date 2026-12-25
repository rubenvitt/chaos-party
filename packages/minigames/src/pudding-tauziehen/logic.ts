/**
 * Logik vom Pudding-Tauziehen (rein, MG-171): Beide Seiten ziehen im Takt am Seil. A zieht, B
 * stemmt sich ein und hält einen Zug der anderen auf. Goldene Schläge zählen viel mehr. Wer daneben
 * drückt, rutscht kurz aus. Ist das Seil ganz drüben, fällt die andere Seite in den Pudding.
 */
import {
  gradeOf,
  LagTrim,
  otherSide,
  PairRules,
  type Crews,
  type Grade,
  type HighlightRule,
  type Side,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const TUG_RULES = {
  startS: 1.6,
  /** Abstand der Schläge am Anfang und am Ende. */
  beatS: [1.05, 0.74],
  windows: { perfect: 0.09, good: 0.2 },
  /** So lange nach dem Schlag wird er gewertet (langsamste Leitung). */
  judgeS: 0.3,
  /** Schläge von einem goldenen bis zum nächsten. */
  goldEvery: [3, 5],
  gold: 2.6,
  /** Weg des Seils je Zug (1 = im Pudding) und Kraft je Größe der Seite. */
  step: 0.23,
  strength: [1, 1.9, 1],
  /** Ausrutscher: so lange kein Griff. */
  slipS: 0.5,
  pauseS: 1.9,
  pull: [1, 2, 1],
  goldPull: [2, 4, 2],
  dunk: 8,
} as const;

export interface Beat {
  readonly id: number;
  readonly at: number;
  readonly gold: boolean;
  readonly acts: Map<Slot, { readonly button: 'a' | 'b'; readonly grade: Grade }>;
}

export type TugEvent =
  | { readonly type: 'slip' | 'grip'; readonly slot: Slot; readonly button: 'a' | 'b' }
  | { readonly type: 'tug'; readonly gold: boolean; readonly toward: Side | null }
  | { readonly type: 'dunk'; readonly side: Side };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'genau', min: 8, text: (name, n) => `${name} zieht ${n}× genau im Takt.` },
  { kind: 'top', stat: 'gehalten', min: 3, text: (name, n) => `${name} hält ${n} Züge auf.` },
  { kind: 'top', stat: 'gerutscht', min: 4, text: (name, n) => `${name} rutscht ${n}× aus.` },
];

export class TugLogic extends PairRules<'genau' | 'gehalten' | 'gerutscht'> {
  protected readonly highlightRules = HIGHLIGHTS;
  /** Kommende und noch nicht gewertete Schläge. */
  readonly beats: Beat[] = [];
  /** −1: Seite 0 hat das Seil ganz bei sich, 1: Seite 1. */
  rope = 0;
  /** Zuletzt im Pudding gelandete Seite und bis wann gepaddelt wird. */
  wet: Side | null = null;
  pauseUntil = 0;
  /** Letzter gewerteter Schlag (Ansicht). */
  tugAt = -9;
  private readonly lag = new LagTrim();
  private readonly slipUntil = new Map<Slot, number>();
  private nextId = 0;
  private toGold = 3;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number, crews?: Crews) {
    super(slots, rng, timeLimitMs, crews);
    this.addBeat(TUG_RULES.startS);
  }

  private get beatS(): number {
    const [slow, fast] = TUG_RULES.beatS;
    return slow + (fast - slow) * this.clock.progress;
  }

  private addBeat(at: number): void {
    const [low, high] = TUG_RULES.goldEvery;
    const gold = --this.toGold <= 0;
    if (gold) this.toGold = low + Math.floor(this.rng.next() * (high - low + 1));
    this.beats.push({ id: this.nextId++, at, gold, acts: new Map() });
  }

  slips(slot: Slot): boolean {
    return this.clock.time < (this.slipUntil.get(slot) ?? 0);
  }

  get paused(): boolean {
    return this.clock.time < this.pauseUntil;
  }

  press(slot: Slot, button: 'a' | 'b'): TugEvent | null {
    this.stir(slot);
    const now = this.clock.time;
    if (this.paused || this.slips(slot)) return null;
    const near = [...this.beats].sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0];
    const offset = near ? this.lag.offset(slot, now, near.at) : 9;
    const grade = gradeOf(offset, TUG_RULES.windows);
    if (near) this.lag.learn(slot, now, near.at);
    if (!near || grade === null || near.acts.has(slot)) {
      this.slipUntil.set(slot, now + TUG_RULES.slipS);
      this.tally.count(slot, 'gerutscht');
      return { type: 'slip', slot, button };
    }
    near.acts.set(slot, { button, grade });
    if (grade === 'perfect') this.tally.count(slot, 'genau');
    return { type: 'grip', slot, button };
  }

  step(dt: number): TugEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: TugEvent[] = [];
    while ((this.beats.at(-1)?.at ?? 0) < now + 1.6) {
      this.addBeat((this.beats.at(-1)?.at ?? now) + this.beatS);
    }
    if (this.wet !== null && !this.paused) {
      this.wet = null;
      this.rope = 0;
    }
    const first = this.beats[0];
    if (!first || now < first.at + TUG_RULES.judgeS) return events;
    this.beats.shift();
    if (!this.paused) events.push(...this.judge(first));
    return events;
  }

  private judge(beat: Beat): TugEvent[] {
    const R = TUG_RULES;
    const force = [this.pullOf(0, beat), this.pullOf(1, beat)] as const;
    const net = (force[1] - force[0]) * R.step * (beat.gold ? R.gold : 1);
    this.rope = Math.max(-1, Math.min(1, this.rope + net));
    this.tugAt = this.clock.time;
    const toward = net === 0 ? null : net > 0 ? 1 : 0;
    const events: TugEvent[] = [{ type: 'tug', gold: beat.gold, toward }];
    if (Math.abs(this.rope) < 1) return events;
    const won: Side = this.rope > 0 ? 1 : 0;
    this.wet = otherSide(won);
    this.pauseUntil = this.clock.time + R.pauseS;
    this.credit(won, R.dunk);
    return [...events, { type: 'dunk', side: this.wet }];
  }

  /**
   * Kraft einer Seite bei diesem Schlag. Wer sich gegenüber einstemmt, nimmt einen Zug weg; Punkte
   * gibt es dafür nur beim goldenen Schlag.
   */
  private pullOf(side: Side, beat: Beat): number {
    const R = TUG_RULES;
    const other = otherSide(side);
    const points = beat.gold ? R.goldPull : R.pull;
    let [pull, hold] = [0, 0];
    for (const [slot, { button, grade }] of beat.acts) {
      const power = grade === 'perfect' ? 1 : 0.6;
      if (button === 'a' && this.sideOf(slot) === side) {
        pull += power * this.bySize(side, R.strength);
        this.board.add(slot, this.bySize(side, points));
      } else if (button === 'b' && this.sideOf(slot) === other) {
        hold += power * this.bySize(other, R.strength);
        this.tally.count(slot, 'gehalten');
        if (beat.gold) this.board.add(slot, this.bySize(other, points));
      }
    }
    return Math.max(0, pull - hold);
  }
}
