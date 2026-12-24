/**
 * Logik von Schlangen-Seilspringen (rein, MG-034): Die Schlange läuft im Kreis; jeder Umlauf
 * endet mit einem Durchschwung am Boden. Mit Finte bleibt sie oben stehen. Ob ein Sprung
 * reichte, entscheidet sich erst, wenn auch ein Druck auf langsamer Leitung angekommen wäre.
 */
import { LAG_RULES, LagTrim, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SEIL_RULES = {
  /** Dauer eines Umlaufs am Anfang und am Ende (s). */
  slowS: 1.3,
  fastS: 0.8,
  firstPassS: 2.2,
  airS: 0.58,
  /** So kurz nach dem Absprung und vor der Landung sind die Füße zu tief. */
  lowS: 0.07,
  /** Nach der Landung in die Knie, ohne Schlange unter sich länger. */
  landS: 0.12,
  emptyS: 0.55,
  /** Umkehrpunkt des Sprungs so nah am Durchschwung = genau. */
  perfectS: 0.1,
  /** Wer nach einer Finte trotzdem richtig springt, bekommt so viel mehr. */
  feintBonus: 3,
  tripS: 0.75,
  feint: { from: 2, chance: 0.5, minS: 0.35, maxS: 0.7 },
} as const;

export interface Jumper {
  readonly slot: Slot;
  jumpAt: number;
  readyAt: number;
  trippedUntil: number;
  streak: number;
  last: 'perfect' | 'clear' | 'trip' | null;
}

/** Ein Umlauf von Durchschwung zu Durchschwung, mit oder ohne Pause oben. */
export interface Turn {
  readonly serial: number;
  readonly from: number;
  readonly spinS: number;
  readonly pauseS: number;
}

export type SeilEvent =
  | { readonly type: 'swing' | 'feint' }
  | { readonly type: 'jump' | 'trip'; readonly who: Jumper }
  | {
      readonly type: 'clear';
      readonly who: Jumper;
      readonly perfect: boolean;
      readonly feint: boolean;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'streak', min: 6, text: (name, n) => `${name} springt ${n}× in Serie.` },
  { kind: 'top', stat: 'fooled', min: 1, text: (name) => `${name} fällt auf die Finte herein.` },
  { kind: 'top', stat: 'trip', min: 3, text: (name, n) => `${name} stolpert ${n}×.` },
];

export class SeilLogic extends MatchRules<'streak' | 'fooled' | 'trip'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly jumpers: Jumper[];
  readonly lag = new LagTrim();
  turn: Turn;
  /** Durchschwünge, über die noch entschieden wird. */
  private readonly open: { readonly at: number; readonly feint: boolean }[] = [];
  private feinting = false;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.jumpers = slots.map((slot) => ({
      slot,
      jumpAt: -9,
      readyAt: 0,
      trippedUntil: 0,
      streak: 0,
      last: null,
    }));
    const { firstPassS, slowS } = SEIL_RULES;
    this.turn = { serial: 0, from: firstPassS - slowS, spinS: slowS, pauseS: 0 };
  }

  jumper(slot: Slot): Jumper | undefined {
    return this.jumpers.find((who) => who.slot === slot);
  }

  /** Hält die Schlange gerade oben inne? */
  get paused(): boolean {
    return this.feinting;
  }

  get passAt(): number {
    return this.turn.from + this.turn.spinS + this.turn.pauseS;
  }

  /** Winkel des Umlaufs 0–1: 0 und 1 am Boden, 0,5 oben. */
  get angle(): number {
    const { from, spinS, pauseS } = this.turn;
    const t = this.clock.time - from;
    if (t < spinS / 2) return Math.max(0, t / spinS);
    return Math.max(0.5, (t - pauseS) / spinS);
  }

  height(who: Jumper): number {
    const t = (this.clock.time - who.jumpAt) / SEIL_RULES.airS;
    return t > 0 && t < 1 ? 4 * t * (1 - t) : 0;
  }

  jump(slot: Slot): SeilEvent | null {
    const who = this.jumper(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.readyAt || now < who.trippedUntil) return null;
    who.jumpAt = now;
    const { airS, landS, emptyS } = SEIL_RULES;
    const nextPass = this.open[0]?.at ?? this.passAt;
    const useful = Math.abs(this.lag.meant(slot, now) + airS / 2 - nextPass) < airS / 2;
    who.readyAt = now + airS + (useful ? landS : emptyS);
    if (!useful) who.streak = 0;
    return { type: 'jump', who };
  }

  step(dt: number): SeilEvent[] {
    if (this.finished) return [];
    const events: SeilEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const { from, spinS, pauseS } = this.turn;
    const top = from + spinS / 2;
    const paused = pauseS > 0 && now >= top && now < top + pauseS;
    if (paused && !this.feinting) events.push({ type: 'feint' });
    this.feinting = paused;
    if (now >= this.passAt) {
      this.open.push({ at: this.passAt, feint: pauseS > 0 });
      events.push({ type: 'swing' });
      this.turn = this.nextTurn();
    }
    const pass = this.open[0];
    if (pass && now >= pass.at + LAG_RULES.maxS) {
      this.open.shift();
      for (const who of this.jumpers) events.push(this.judge(who, pass.at, pass.feint, now));
    }
    return events;
  }

  private judge(who: Jumper, passAt: number, feint: boolean, now: number): SeilEvent {
    const { airS, lowS, perfectS, feintBonus, tripS } = SEIL_RULES;
    const middle = who.jumpAt + airS / 2;
    const off = this.lag.offset(who.slot, middle, passAt);
    this.lag.learn(who.slot, middle, passAt);
    if (Math.abs(off) > airS / 2 - lowS) {
      who.streak = 0;
      who.last = 'trip';
      who.trippedUntil = now + tripS;
      this.tally.count(who.slot, 'trip');
      if (feint) this.tally.count(who.slot, 'fooled');
      return { type: 'trip', who };
    }
    const perfect = Math.abs(off) <= perfectS;
    who.streak++;
    who.last = perfect ? 'perfect' : 'clear';
    this.board.add(who.slot, (perfect ? 2 : 1) + (feint ? feintBonus : 0));
    this.tally.peak(who.slot, 'streak', who.streak);
    return { type: 'clear', who, perfect, feint };
  }

  private nextTurn(): Turn {
    const { slowS, fastS, feint } = SEIL_RULES;
    const serial = this.turn.serial + 1;
    const fakes = serial >= feint.from && this.turn.pauseS === 0 && this.rng.next() < feint.chance;
    const pauseS = fakes ? feint.minS + this.rng.next() * (feint.maxS - feint.minS) : 0;
    const spinS = slowS + (fastS - slowS) * this.clock.progress;
    return { serial, from: this.passAt, spinS, pauseS };
  }
}
