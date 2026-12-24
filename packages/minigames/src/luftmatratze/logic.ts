/**
 * Logik von Luftmatratze (rein, MG-051): Pumpen lohnt nur mit ganzem Hub, Lecks öffnen sich
 * überraschend, wachsen und lassen sich nur mit gehaltenem B flicken.
 */
import { MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const MATRATZE_RULES = {
  /** So lange kommt die Pumpe hoch; früher gedrückt bringt quadratisch weniger. */
  strokeS: 0.32,
  gain: 3.4,
  full: 100,
  /** Punkte je voller Matratze (die laufende zählt anteilig). */
  worth: 50,
  /** Luftverlust je Sekunde bei Leckgröße 1 und wie schnell es bis `leakMax` wächst. */
  lossPerS: 7,
  growPerS: 0.8,
  leakMax: 3.5,
  /** Flickzeit: Grundzeit plus Zuschlag je Größe (s). */
  sealS: 0.35,
  sealPerSizeS: 0.3,
  /** Pause bis zum nächsten Leck am Anfang und am Ende (s, von bis). */
  gapS: [1.2, 4.6],
  endFactor: 0.6,
  /** Der Igel piekst die Führung öfter und die Letzte seltener. */
  leaderGap: 0.6,
  lastGap: 2.2,
  spots: 5,
} as const;

export interface Leak {
  /** Fortlaufend je Matratze, damit Ansicht und Bots neue Lecks erkennen. */
  readonly id: number;
  /** Rille der Matratze (0 … spots − 1). */
  readonly spot: number;
  size: number;
  /** Geflickt zu 0–1. */
  sealed: number;
}

export interface Mattress {
  readonly slot: Slot;
  air: number;
  fulls: number;
  strokeAt: number;
  holding: boolean;
  leak: Leak | null;
  leaks: number;
  leakAt: number;
}

export interface MatratzeEvent {
  readonly type: 'pump' | 'pfft' | 'leak' | 'seal' | 'full';
  readonly slot: Slot;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'schnell', min: 4, text: (name, n) => `${name} flickt ${n} Lecks sofort.` },
  { kind: 'top', stat: 'verlust', min: 40, text: (name, n) => `${name} verliert ${n} Liter Luft.` },
  { kind: 'top', stat: 'pfft', min: 15, text: (name, n) => `${name} hämmert ${n}× heiße Luft.` },
];

export class MatratzeLogic extends MatchRules<'schnell' | 'verlust' | 'pfft'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly mattresses: Mattress[];
  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.mattresses = slots.map((slot) => {
      const start = { air: 0, fulls: 0, strokeAt: -1, holding: false, leak: null, leaks: 0 };
      return { slot, leakAt: 1.5 + this.rng.next() * 3, ...start };
    });
  }

  mattress(slot: Slot): Mattress | undefined {
    return this.mattresses.find((mattress) => mattress.slot === slot);
  }

  pump(slot: Slot): MatratzeEvent | null {
    const me = this.mattress(slot);
    if (!me || me.holding || this.finished) return null;
    const { strokeS, gain, full } = MATRATZE_RULES;
    const now = this.clock.time;
    const stroke = Math.min(1, (now - me.strokeAt) / strokeS);
    me.strokeAt = now;
    me.air += gain * stroke * stroke;
    if (stroke < 0.6) this.tally.count(slot, 'pfft');
    const done = me.air >= full;
    if (done) {
      me.fulls++;
      me.air -= full;
    }
    this.score(me);
    return { type: done ? 'full' : stroke < 0.6 ? 'pfft' : 'pump', slot };
  }

  hold(slot: Slot, on: boolean): null {
    const me = this.mattress(slot);
    if (me) me.holding = on;
    return null;
  }

  step(dt: number): MatratzeEvent[] {
    if (this.finished) return [];
    const events: MatratzeEvent[] = [];
    this.clock.tick(dt);
    for (const me of this.mattresses) {
      const type = me.leak ? this.stepLeak(me, me.leak, dt) : this.open(me);
      if (type) events.push({ type, slot: me.slot });
      this.score(me);
    }
    return events;
  }

  private open(me: Mattress): 'leak' | null {
    if (this.clock.time < me.leakAt) return null;
    const spot = Math.floor(this.rng.next() * MATRATZE_RULES.spots);
    me.leak = { id: me.leaks, spot, size: 1, sealed: 0 };
    return 'leak';
  }

  private stepLeak(me: Mattress, leak: Leak, dt: number): 'seal' | null {
    const R = MATRATZE_RULES;
    if (!me.holding) {
      leak.sealed = 0;
      leak.size = Math.min(R.leakMax, leak.size + R.growPerS * dt);
      const lost = Math.min(me.air, leak.size * R.lossPerS * dt);
      me.air -= lost;
      this.tally.count(me.slot, 'verlust', lost);
      return null;
    }
    leak.sealed += dt / (R.sealS + R.sealPerSizeS * leak.size);
    if (leak.sealed < 1) return null;
    if (leak.size < 1.6) this.tally.count(me.slot, 'schnell');
    me.leak = null;
    me.leaks++;
    me.leakAt = this.clock.time + this.gap(me.slot);
    return 'seal';
  }

  private gap(slot: Slot): number {
    const { gapS, endFactor } = MATRATZE_RULES;
    const gap = gapS[0] + this.rng.next() * (gapS[1] - gapS[0]);
    return gap * (1 + (endFactor - 1) * this.clock.progress) * this.luck(slot);
  }

  /** Der Igel piekst am liebsten in die vollste Matratze und lässt die flachste länger in Ruhe. */
  private luck(slot: Slot): number {
    const mine = this.board.get(slot);
    const all = this.mattresses.map((other) => this.board.get(other.slot));
    if (Math.max(...all) === Math.min(...all)) return 1;
    if (mine === Math.max(...all)) return MATRATZE_RULES.leaderGap;
    return mine === Math.min(...all) ? MATRATZE_RULES.lastGap : 1;
  }

  private score(me: Mattress): void {
    const { worth, full } = MATRATZE_RULES;
    this.board.set(me.slot, Math.floor((me.fulls + me.air / full) * worth));
  }

  protected override facts() {
    return { verlust: (slot: Slot) => Math.round(this.tally.get(slot, 'verlust')) };
  }
}
