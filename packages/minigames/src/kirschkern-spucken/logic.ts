/**
 * Logik von Kirschkern-Spucken (rein, MG-069): sechs Kerne je Platz. A halten bläst die Backen auf,
 * loslassen hält den Druck fest, dann pendelt der Winkel und A spuckt. Wind und Spatzen gelten für
 * alle Bahnen gleich, es zählt die Summe der Meter.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const KERN_RULES = {
  pits: 6,
  /** Volle Backen nach dieser Zeit, kurz danach platzen sie. */
  chargeS: 0.95,
  burstS: 0.14,
  gulpS: 1.5,
  /** Winkel pendelt zwischen diesen Grenzen (Grad), so lange für hin und zurück. */
  minDeg: 8,
  maxDeg: 78,
  swingS: 1.7,
  /** Wer nie spuckt, spuckt nach dieser Zeit trotzdem. */
  dawdleS: 6,
  baseSpeed: 5,
  chargeSpeed: 7.5,
  gravity: 9.8,
  mouthY: 1.1,
  /** Rücken- oder Gegenwind (Beschleunigung) und wie lange er bleibt. */
  wind: 2,
  windS: [6, 9],
  /** Spatzen: Bahnen (Weite, Höhe) und wie weit sie schnappen. */
  sparrows: 2,
  snapR: 0.55,
} as const;

export interface Pit {
  readonly id: number;
  readonly slot: Slot;
  d: number;
  h: number;
  vd: number;
  vh: number;
}

export type SpitterPhase = 'bereit' | 'backen' | 'winkel' | 'flug' | 'verschluckt' | 'fertig';

export interface Spitter {
  readonly slot: Slot;
  phase: SpitterPhase;
  since: number;
  power: number;
  pits: number;
  /** Letzte und beste Weite (Meter). */
  last: number | null;
  best: number;
}

export interface Sparrow {
  readonly id: number;
  /** Weite und Höhe, in jeder Bahn gleich. */
  d: number;
  h: number;
  dir: 1 | -1;
}

export interface KernEvent {
  readonly type: 'set' | 'spit' | 'gulp' | 'land' | 'snap' | 'wind';
  readonly slot?: Slot;
  readonly d?: number;
  readonly h?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'weit', min: 1, text: (name, n) => `${name} spuckt ${n}× über 15 Meter.` },
  { kind: 'top', stat: 'spatz', min: 2, text: (name, n) => `${name} füttert ${n} Spatzen.` },
  { kind: 'top', stat: 'verschluckt', text: (name, n) => `${name} verschluckt ${n} Kerne.` },
];

/** Winkel (Grad) des Pendels nach `seconds`; startet flach. */
export function swingDeg(seconds: number): number {
  const { maxDeg, minDeg, swingS } = KERN_RULES;
  const share = (1 - Math.cos((seconds / swingS) * Math.PI * 2)) / 2;
  return minDeg + share * (maxDeg - minDeg);
}

/** Startgeschwindigkeit eines Kerns. */
export function launchPit(power: number, deg: number): { vd: number; vh: number } {
  const speed = KERN_RULES.baseSpeed + power * KERN_RULES.chargeSpeed;
  const angle = (deg * Math.PI) / 180;
  return { vd: Math.cos(angle) * speed, vh: Math.sin(angle) * speed };
}

/** Ein Flugschritt. */
export function flyPit(pit: Omit<Pit, 'id' | 'slot'>, wind: number, dt: number): void {
  pit.vd += wind * dt;
  pit.vh -= KERN_RULES.gravity * dt;
  pit.d = Math.max(0, pit.d + pit.vd * dt);
  pit.h += pit.vh * dt;
}

export class KernLogic extends MatchRules<'weit' | 'spatz' | 'verschluckt'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly spitters: Spitter[];
  readonly sparrows: Sparrow[];
  pits: Pit[] = [];
  wind = 0;
  private windAt = 0;
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.spitters = slots.map((slot) => {
      const start = { phase: 'bereit' as const, since: 0, power: 0, last: null, best: 0 };
      return { slot, pits: KERN_RULES.pits, ...start };
    });
    this.sparrows = Array.from({ length: KERN_RULES.sparrows }, (_, id) => {
      return { id, d: 6 + id * 4, h: this.height(), dir: id % 2 === 0 ? 1 : -1 };
    });
    this.blow();
  }

  override get finished(): boolean {
    return super.finished || this.spitters.every(({ phase }) => phase === 'fertig');
  }

  spitter(slot: Slot): Spitter | undefined {
    return this.spitters.find((who) => who.slot === slot);
  }

  /** Winkel des Pendels gerade eben (Grad). */
  deg(who: Spitter): number {
    return swingDeg(this.clock.time - who.since);
  }

  press(slot: Slot): KernEvent | null {
    const who = this.spitter(slot);
    if (!who || this.finished) return null;
    if (who.phase === 'bereit') {
      this.enter(who, 'backen');
      who.power = 0;
      return null;
    }
    return who.phase === 'winkel' ? this.spit(who) : null;
  }

  release(slot: Slot): KernEvent | null {
    const who = this.spitter(slot);
    if (who?.phase !== 'backen' || this.finished) return null;
    this.enter(who, 'winkel');
    return { type: 'set', slot };
  }

  step(dt: number): KernEvent[] {
    if (this.finished) return [];
    const R = KERN_RULES;
    const events: KernEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.windAt) {
      this.blow();
      events.push({ type: 'wind' });
    }
    for (const bird of this.sparrows) {
      bird.d += bird.dir * 1.3 * dt;
      if (bird.d >= 4 && bird.d <= 13) continue;
      bird.dir = bird.d < 4 ? 1 : -1;
      bird.h = this.height();
    }
    for (const who of this.spitters) {
      const since = now - who.since;
      if (who.phase === 'backen') {
        who.power = Math.min(1, since / R.chargeS);
        if (since > R.chargeS + R.burstS) {
          this.tally.count(who.slot, 'verschluckt');
          events.push({ type: 'gulp', slot: who.slot });
          this.used(who, 'verschluckt');
        }
      } else if (who.phase === 'winkel' && since > R.dawdleS) {
        events.push(this.spit(who));
      } else if (who.phase === 'verschluckt' && since > R.gulpS) {
        this.enter(who, who.pits > 0 ? 'bereit' : 'fertig');
      }
    }
    for (const pit of [...this.pits]) this.fly(pit, dt, events);
    return events;
  }

  private spit(who: Spitter): KernEvent {
    const speed = launchPit(who.power, this.deg(who));
    const { slot } = who;
    this.pits.push({ id: this.serial++, slot, d: 0, h: KERN_RULES.mouthY, ...speed });
    this.used(who, 'flug');
    return { type: 'spit', slot };
  }

  private fly(pit: Pit, dt: number, events: KernEvent[]): void {
    flyPit(pit, this.wind, dt);
    const { snapR } = KERN_RULES;
    const bird = this.sparrows.find(({ d, h }) => Math.hypot(d - pit.d, h - pit.h) < snapR);
    if (!bird && pit.h > 0) return;
    this.pits = this.pits.filter((other) => other !== pit);
    const { d, slot } = pit;
    const who = this.spitter(slot);
    // Geschnappt zählt nur die halbe Strecke.
    const metres = Math.round(bird ? d / 2 : d);
    this.board.add(slot, metres);
    if (bird) this.tally.count(slot, 'spatz');
    else if (metres > 15) this.tally.count(slot, 'weit');
    if (who) {
      who.last = metres;
      who.best = Math.max(who.best, metres);
      this.enter(who, who.pits > 0 ? 'bereit' : 'fertig');
    }
    events.push({ type: bird ? 'snap' : 'land', slot, d, h: Math.max(0, pit.h) });
  }

  private used(who: Spitter, phase: SpitterPhase): void {
    who.pits--;
    this.enter(who, phase);
  }

  private enter(who: Spitter, phase: SpitterPhase): void {
    who.phase = phase;
    who.since = this.clock.time;
  }

  private height(): number {
    return 1.6 + this.rng.next() * 2.6;
  }

  private blow(): void {
    const { wind, windS } = KERN_RULES;
    const old = this.wind;
    do this.wind = this.rng.pick([-1, -0.5, 0, 0.5, 1]) * wind;
    while (this.wind === old);
    this.windAt = this.clock.time + windS[0] + this.rng.next() * (windS[1] - windS[0]);
  }
}
