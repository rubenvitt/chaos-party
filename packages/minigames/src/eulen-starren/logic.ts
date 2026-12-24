/**
 * Logik von Eulen-Starren (rein, MG-048): Offene Augen trocknen aus und werden dabei mehr wert. Die
 * Glühbirne glimmt an und blitzt dann; wer die Augen offen hat, bekommt seine Starrstufe. Andere
 * Lichter glimmen genauso an (`SignalPlan`) und bringen nichts.
 */
import { MatchRules, SignalPlan, type HighlightRule, type Signal } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Lamp = 'birne' | 'disco' | 'laterne' | 'mond';

export const EULEN_RULES = {
  lamps: { real: 'birne', fakes: ['disco', 'laterne', 'mond'], maxFakes: 2, gapS: [0.5, 1.5] },
  /** So lange glimmt ein Licht, bevor es aufblitzt. */
  glowS: 1,
  pauseS: 0.4,
  /** Nach so vielen Sekunden tränen die Augen, am Anfang und am Ende. */
  dryS: [5, 3.6],
  blinkS: 0.45,
  tearsS: 2.4,
  /** Punkte je Starrstufe. */
  worth: [1, 2, 3, 5, 7],
} as const;

export interface Starer {
  readonly slot: Slot;
  /** Augen offen seit; liegt beim Blinzeln in der Zukunft. */
  openAt: number;
  crying: boolean;
  /** Zuletzt bekommene Punkte und wann. */
  gained: number;
  gainedAt: number;
}

export type EulenEvent =
  | { readonly type: 'glow' | 'flash'; readonly lamp: Lamp }
  | { readonly type: 'seen'; readonly slot: Slot; readonly points: number; readonly top: boolean }
  | { readonly type: 'blink' | 'tears'; readonly slot: Slot };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'eisern', min: 2, text: (name, n) => `${name} starrt ${n}× eisern durch.` },
  { kind: 'top', stat: 'traenen', min: 3, text: (name, n) => `${name} weint ${n}× vor der Eule.` },
];

export class EulenLogic extends MatchRules<'eisern' | 'traenen'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly starers: Starer[];
  signals: Signal<Lamp>[] = [];
  private readonly plan: SignalPlan<Lamp>;
  private glowed = -1;
  private flashed = -1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.plan = new SignalPlan<Lamp>(EULEN_RULES.lamps, rng);
    this.starers = slots.map((slot) => {
      return { slot, openAt: 0, crying: false, gained: 0, gainedAt: -9 };
    });
    this.signals = this.plan.round(0.8, EULEN_RULES.glowS);
  }

  starer(slot: Slot): Starer | undefined {
    return this.starers.find((starer) => starer.slot === slot);
  }

  isOpen(starer: Starer): boolean {
    return this.clock.time >= starer.openAt;
  }

  /** Sekunden bis zu Tränen bei frischen Augen; die Nachtluft wird trockener. */
  get dryS(): number {
    const [early, late] = EULEN_RULES.dryS;
    return early + (late - early) * this.clock.progress;
  }

  /** Wie trocken die Augen sind, 0–1. */
  dryness(starer: Starer): number {
    return Math.max(0, Math.min(1, (this.clock.time - starer.openAt) / this.dryS));
  }

  /** Starrstufe 0–4. */
  level(starer: Starer): number {
    const { worth } = EULEN_RULES;
    return Math.min(worth.length - 1, Math.floor(this.dryness(starer) * worth.length));
  }

  /** Licht, das gerade angeht (`undefined` = dunkel). */
  get glowing(): Signal<Lamp> | undefined {
    const now = this.clock.time;
    return this.signals.find((signal) => now >= signal.at && now < signal.until);
  }

  blink(slot: Slot): EulenEvent | null {
    const starer = this.starer(slot);
    if (!starer || this.finished || !this.isOpen(starer)) return null;
    starer.openAt = this.clock.time + EULEN_RULES.blinkS;
    starer.crying = false;
    return { type: 'blink', slot };
  }

  step(dt: number): EulenEvent[] {
    if (this.finished) return [];
    const events: EulenEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const starer of this.starers) {
      if (this.isOpen(starer)) starer.crying = false;
      if (this.dryness(starer) < 1) continue;
      starer.openAt = now + EULEN_RULES.tearsS;
      starer.crying = true;
      this.tally.count(starer.slot, 'traenen');
      events.push({ type: 'tears', slot: starer.slot });
    }
    for (const signal of this.signals) {
      if (now >= signal.at && signal.id > this.glowed) {
        this.glowed = signal.id;
        events.push({ type: 'glow', lamp: signal.kind });
      }
      if (now < signal.until || signal.id <= this.flashed) continue;
      this.flashed = signal.id;
      events.push({ type: 'flash', lamp: signal.kind });
      if (signal.real) this.reward(events, now);
    }
    if (this.signals.every((signal) => signal.id <= this.flashed)) {
      this.signals = this.plan.round(now + EULEN_RULES.pauseS, EULEN_RULES.glowS);
    }
    return events;
  }

  private reward(events: EulenEvent[], now: number): void {
    const { worth } = EULEN_RULES;
    for (const starer of this.starers) {
      if (!this.isOpen(starer)) continue;
      const level = this.level(starer);
      const top = level === worth.length - 1;
      starer.gained = worth[level] ?? 1;
      starer.gainedAt = now;
      this.board.add(starer.slot, starer.gained);
      if (top) this.tally.count(starer.slot, 'eisern');
      events.push({ type: 'seen', slot: starer.slot, points: starer.gained, top });
    }
  }
}
