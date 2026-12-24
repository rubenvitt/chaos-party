/**
 * Logik von Eichhörnchen-Schanze (rein, MG-040): Durchgänge aus Anlauf, Flug und Auslauf, alle
 * zugleich. Das Fähnchen zeigt den besten Absprung; der Wind schiebt es, bis es kurz vorher
 * steht. Weite kommt aus der Genauigkeit, Haltung aus einem zweiten Druck bei der Landung.
 */
import {
  LagTrim,
  MatchRules,
  gradeOf,
  missedAfter,
  type Grade,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const SCHANZE_RULES = {
  jumps: 6,
  /** Vom Start bis zur Tischkante (s). */
  runS: 2.7,
  /** Das Fähnchen steht um höchstens so viel (s) vor der Kante. */
  flagS: [0.12, 0.75],
  /** So lange vor dem besten Absprung rührt sich das Fähnchen nicht mehr (s). */
  settledS: 0.7,
  /** Rückenwind 0–1 bringt bis zu so viel mehr Weite. */
  windGain: 0.5,
  /** Meter bei verpatztem und bei perfektem Absprung. */
  weakM: 5,
  bestM: 20,
  /** Bis zu diesem Zeitfehler (s) fällt die Weite von `bestM` auf `weakM`. */
  spreadS: 0.3,
  /** Wer gar nicht springt, plumpst von der Kante. */
  plopM: 3,
  /** Flugdauer (s): fester Teil plus Anteil je Meter. */
  flight: { base: 0.8, perM: 0.03 },
  posture: { perfect: 5, good: 2 } satisfies Record<Grade, number>,
  /** Der letzte Durchgang zählt doppelt. */
  finalWorth: 2,
  firstS: 0.6,
  /** Fester Abstand der Durchgänge (s), lang genug für den weitesten Flug und das Ergebnis. */
  heatS: 5.9,
} as const;

export interface Jumper {
  readonly slot: Slot;
  state: 'run' | 'fly' | 'landed';
  offAt: number;
  landAt: number;
  /** Weite ohne Haltung (m). */
  metres: number;
  /** `null` = noch nicht entschieden, `false` = keine Haltung. */
  posture: Grade | false | null;
  gained: number;
}

export interface Heat {
  readonly serial: number;
  readonly startAt: number;
  readonly edgeAt: number;
  /** Bester Absprung (s Spielzeit). */
  readonly flagAt: number;
  /** Rückenwind 0–1. */
  readonly wind: number;
  readonly worth: number;
}

export type SchanzeEvent =
  | { readonly type: 'heat'; readonly heat: Heat }
  | { readonly type: 'off'; readonly who: Jumper; readonly grade: Grade | null }
  | { readonly type: 'land'; readonly who: Jumper }
  | { readonly type: 'posture'; readonly who: Jumper; readonly grade: Grade };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'best', min: 20, text: (name, n) => `${name} fliegt ${n} m weit.` },
  { kind: 'top', stat: 'posture', min: 3, text: (name, n) => `${name} landet ${n}× elegant.` },
  { kind: 'top', stat: 'plop', text: (name) => `${name} plumpst von der Schanze.` },
];

export class SchanzeLogic extends MatchRules<'best' | 'posture' | 'plop'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly jumpers: Jumper[];
  /** Zwei Drücke je Durchgang: Der Ausgleich muss schnell lernen. */
  readonly lag = new LagTrim(1);
  heat: Heat;
  private readonly sway: number;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.sway = rng.next() * 6;
    this.jumpers = slots.map((slot) => ({
      slot,
      state: 'run',
      offAt: 0,
      landAt: 0,
      metres: 0,
      posture: null,
      gained: 0,
    }));
    this.heat = this.line(0, SCHANZE_RULES.firstS);
  }

  jumper(slot: Slot): Jumper | undefined {
    return this.jumpers.find((who) => who.slot === slot);
  }

  /** Wo das Fähnchen gerade steckt, als Zeitpunkt des Vorbeifahrens (s). */
  flagNow(): number {
    const { flagAt } = this.heat;
    const left = flagAt - SCHANZE_RULES.settledS - this.clock.time;
    return left <= 0 ? flagAt : flagAt + Math.sin(this.sway + left * 2.4) * Math.min(0.35, left);
  }

  press(slot: Slot): SchanzeEvent | null {
    const who = this.jumper(slot);
    const now = this.clock.time;
    if (!who || this.finished) return null;
    if (who.state === 'run') {
      // Vor dem Anlauf darf man den Knopf ausprobieren.
      if (now < this.heat.startAt + 0.4) return null;
      const off = this.lag.offset(slot, now, this.heat.flagAt);
      this.lag.learn(slot, now, this.heat.flagAt);
      const { bestM, weakM, spreadS, windGain } = SCHANZE_RULES;
      const share = Math.max(0, 1 - Math.abs(off) / spreadS);
      const metres = weakM + (bestM - weakM) * share * (1 + windGain * this.heat.wind);
      this.launch(who, now, Math.round(metres));
      return { type: 'off', who, grade: gradeOf(off) };
    }
    if (who.posture !== null || now < who.offAt + 0.35) return null;
    const grade = gradeOf(this.lag.offset(slot, now, who.landAt));
    this.lag.learn(slot, now, who.landAt);
    who.posture = grade ?? false;
    if (!grade) return null;
    this.credit(who, SCHANZE_RULES.posture[grade]);
    this.tally.count(slot, 'posture');
    return { type: 'posture', who, grade };
  }

  step(dt: number): SchanzeEvent[] {
    if (this.finished) return [];
    const events: SchanzeEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const who of this.jumpers) {
      if (who.state === 'run' && now > missedAfter(this.heat.edgeAt)) {
        this.launch(who, now, SCHANZE_RULES.plopM);
        who.posture = false;
        this.tally.count(who.slot, 'plop');
        events.push({ type: 'off', who, grade: null });
      } else if (who.state === 'fly' && now >= who.landAt) {
        who.state = 'landed';
        events.push({ type: 'land', who });
      }
    }
    const { jumps, heatS } = SCHANZE_RULES;
    const nextAt = this.heat.startAt + heatS;
    if (now >= nextAt && this.heat.serial + 1 < jumps) {
      this.heat = this.line(this.heat.serial + 1, nextAt);
      events.push({ type: 'heat', heat: this.heat });
    }
    return events;
  }

  private launch(who: Jumper, now: number, metres: number): void {
    const { base, perM } = SCHANZE_RULES.flight;
    who.state = 'fly';
    who.offAt = now;
    who.metres = metres;
    who.landAt = now + base + metres * perM;
    this.credit(who, metres);
    this.tally.peak(who.slot, 'best', metres);
  }

  private credit(who: Jumper, metres: number): void {
    who.gained += metres * this.heat.worth;
    this.board.add(who.slot, metres * this.heat.worth);
  }

  private line(serial: number, startAt: number): Heat {
    const { runS, flagS, jumps, finalWorth } = SCHANZE_RULES;
    for (const who of this.jumpers) {
      who.state = 'run';
      who.posture = null;
      who.gained = 0;
      who.metres = 0;
    }
    const wind = serial === 0 ? 0.3 : this.rng.next();
    const edgeAt = startAt + runS;
    // Mehr Rückenwind heißt früher abspringen.
    const flagAt = edgeAt - (flagS[0] + (flagS[1] - flagS[0]) * wind);
    const worth = serial === jumps - 1 ? finalWorth : 1;
    return { serial, startAt, edgeAt, flagAt, wind, worth };
  }
}
