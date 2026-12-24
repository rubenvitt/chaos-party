/**
 * Logik von Wasserpistolen-Duell (rein, MG-042): Runden aus falschen Wörtern und einem „LOS“
 * (`SignalPlan`). Wer A hält, pumpt; nach `fullS` ist der Tank voll, danach entweicht der Druck.
 * Loslassen bei „LOS“ zählt den Druck, sonst wird man selbst nass. Wie schnell jemand reagiert,
 * zählt nicht; der stärkste Strahl der Runde bekommt einen Bonus.
 */
import {
  MatchRules,
  SIGNAL_GRACE_S,
  SignalPlan,
  uniqueMax,
  type HighlightRule,
  type Signal,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Word = 'los' | 'lasso' | 'solo' | 'sos';

export const DUELL_RULES = {
  words: { real: 'los', fakes: ['lasso', 'solo', 'sos'], maxFakes: 2, gapS: [0.7, 1.7] },
  /** So lange steht ein Wort (s), am Anfang und am Ende. */
  showS: [1.25, 0.95],
  pauseS: 0.8,
  fullS: 1.5,
  /** Druckverlust je Sekunde nach dem vollen Tank und was mindestens bleibt. */
  leak: 0.17,
  minPressure: 0.2,
  litres: 10,
  /** Bonus für den stärksten Strahl der Runde. */
  bonus: 4,
  /** Darunter tropft es nur: kein Fehlstart. */
  drip: 0.12,
} as const;

export interface Shooter {
  readonly slot: Slot;
  /** Pumpt seit (`null` = nicht). */
  pumpAt: number | null;
  wetUntil: number;
  /** Letzter Schuss bei „LOS“: Runde, Liter, Zeitpunkt. */
  shot: { readonly round: number; readonly litres: number; readonly at: number } | null;
}

export type DuellEvent =
  | { readonly type: 'word'; readonly word: Word }
  | { readonly type: 'shot'; readonly slot: Slot; readonly litres: number }
  | { readonly type: 'wet' | 'best'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'stark', min: 2, text: (name, n) => `${name} spritzt ${n}× am stärksten.` },
  { kind: 'top', stat: 'nass', min: 2, text: (name, n) => `${name} macht sich ${n}× selbst nass.` },
  { kind: 'top', stat: 'voll', min: 2, text: (name, n) => `${name} trifft ${n}× mit vollem Tank.` },
];

export class DuellLogic extends MatchRules<'stark' | 'nass' | 'voll'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly shooters: Shooter[];
  /** Zeichen dieser Runde; das letzte ist das echte. */
  signals: Signal<Word>[] = [];
  round = 0;
  private readonly plan: SignalPlan<Word>;
  private announced = -1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.plan = new SignalPlan<Word>(DUELL_RULES.words, rng);
    this.shooters = slots.map((slot) => ({ slot, pumpAt: null, wetUntil: 0, shot: null }));
    this.signals = this.plan.round(0.8, DUELL_RULES.showS[0]);
  }

  shooter(slot: Slot): Shooter | undefined {
    return this.shooters.find((shooter) => shooter.slot === slot);
  }

  /** Wort, das gerade auf der Tafel steht. */
  get sign(): Signal<Word> | undefined {
    const now = this.clock.time;
    return this.signals.find((signal) => now >= signal.at && now < signal.until);
  }

  /** Druck im Tank, 0–1. */
  pressure(shooter: Shooter): number {
    if (shooter.pumpAt === null) return 0;
    const { fullS, leak, minPressure } = DUELL_RULES;
    const held = this.clock.time - shooter.pumpAt;
    return held <= fullS ? held / fullS : Math.max(minPressure, 1 - (held - fullS) * leak);
  }

  pump(slot: Slot): null {
    const shooter = this.shooter(slot);
    const now = this.clock.time;
    if (!shooter || this.finished || now < shooter.wetUntil) return null;
    shooter.pumpAt ??= now;
    return null;
  }

  release(slot: Slot): DuellEvent | null {
    const shooter = this.shooter(slot);
    if (!shooter || this.finished || shooter.pumpAt === null) return null;
    const R = DUELL_RULES;
    const now = this.clock.time;
    const pressure = this.pressure(shooter);
    shooter.pumpAt = null;
    if (pressure < R.drip) return null;
    const real = this.signals.at(-1);
    const open = real && now >= real.at && now < real.until + SIGNAL_GRACE_S;
    if (!open) {
      // Wer sich selbst nass macht, sitzt den Rest der Runde aus.
      shooter.wetUntil = (real?.until ?? now) + SIGNAL_GRACE_S;
      this.tally.count(slot, 'nass');
      return { type: 'wet', slot };
    }
    if (shooter.shot?.round === this.round) return null;
    const litres = Math.max(1, Math.round(pressure * R.litres));
    shooter.shot = { round: this.round, litres, at: now };
    this.board.add(slot, litres);
    if (litres >= R.litres) this.tally.count(slot, 'voll');
    return { type: 'shot', slot, litres };
  }

  step(dt: number): DuellEvent[] {
    if (this.finished) return [];
    const events: DuellEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const { sign } = this;
    if (sign && sign.id > this.announced) {
      this.announced = sign.id;
      events.push({ type: 'word', word: sign.kind });
    }
    const real = this.signals.at(-1);
    if (real && now >= real.until + SIGNAL_GRACE_S) {
      const shots = this.shooters.filter((shooter) => shooter.shot?.round === this.round);
      const best = uniqueMax(shots, (shooter) => shooter.shot?.litres ?? 0);
      if (best) {
        this.board.add(best.slot, DUELL_RULES.bonus);
        this.tally.count(best.slot, 'stark');
        events.push({ type: 'best', slot: best.slot });
      }
      this.round++;
      const [early, late] = DUELL_RULES.showS;
      const showS = early + (late - early) * this.clock.progress;
      this.signals = this.plan.round(now + DUELL_RULES.pauseS, showS);
    }
    return events;
  }
}
