/**
 * Logik von Rübenziehen (rein, MG-055): Züge mit A und B im Wechsel, ohne Pause werden sie stärker.
 * Jede Rübe zieht nach eigenem Plan zurück, kurz vorher wackeln die Blätter. Wer dann noch zieht,
 * fällt um. Wer zuerst drei Rüben hat, beendet das Rennen.
 */
import { MatchRules, SIGNAL_GRACE_S, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const RUEBEN_RULES = {
  /** Länge der drei Rüben (cm). */
  sizes: [120, 170, 230],
  /** So lange holt man für einen vollen Zug aus; früher bringt quadratisch weniger. */
  pullS: 0.2,
  gain: 3,
  /** Jeder saubere Wechsel macht stärker, bis zu diesem Vielfachen dazu. */
  gripStep: 0.2,
  gripMax: 5,
  /** Nach so langer Pause ist der Griff weg (die Zeit, in der die Rübe zieht, zählt nicht). */
  gripS: 0.75,
  /** Ruhe, Warnung und Zurückziehen (s, von bis). */
  calmS: [1, 3.6],
  warnS: 0.75,
  tugS: [0.6, 1.3],
  fallS: 2,
  slide: 16,
  popS: 0.8,
} as const;

export type Hand = 'a' | 'b';

export interface Puller {
  readonly slot: Slot;
  /** Nummer der Rübe (0–2) und wie weit sie heraus ist (cm). */
  turnip: number;
  height: number;
  hand: Hand | null;
  pulledAt: number;
  grip: number;
  /** Pause bis (nach einem Sturz oder zwischen zwei Rüben), davon im Dreck bis. */
  downUntil: number;
  fallenUntil: number;
  /** Nächstes (oder laufendes) Zurückziehen. */
  tug: { readonly id: number; readonly from: number; readonly until: number };
}

export type Mood = 'ruhig' | 'warnt' | 'zieht';

export interface RuebenEvent {
  readonly type: 'pull' | 'slip' | 'warn' | 'tug' | 'fall' | 'pop' | 'done';
  readonly slot: Slot;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'umfaller', min: 2, text: (name, n) => `${name} landet ${n}× im Dreck.` },
  {
    kind: 'top',
    stat: 'griff',
    min: 12,
    text: (name, n) => `${name} zieht ${n}× mit voller Kraft.`,
  },
];

export class RuebenLogic extends MatchRules<'umfaller' | 'griff'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pullers: Puller[];
  winner: Slot | null = null;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.pullers = slots.map((slot) => {
      const start = { turnip: 0, height: 0, hand: null, pulledAt: -1, grip: 0 };
      return { slot, ...start, downUntil: 0, fallenUntil: 0, tug: this.plan(0, 0.8) };
    });
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  puller(slot: Slot): Puller | undefined {
    return this.pullers.find((puller) => puller.slot === slot);
  }

  mood({ tug }: Puller): Mood {
    const now = this.clock.time;
    if (now >= tug.from) return 'zieht';
    return now >= tug.from - RUEBEN_RULES.warnS ? 'warnt' : 'ruhig';
  }

  pull(slot: Slot, hand: Hand): RuebenEvent | null {
    const R = RUEBEN_RULES;
    const me = this.puller(slot);
    const now = this.clock.time;
    if (!me || this.finished || now < me.downUntil) return null;
    // Nachfrist: Der Zug war auf einer langsamen Leitung noch vor dem Ruck gemeint.
    if (now >= me.tug.from + SIGNAL_GRACE_S) {
      me.downUntil = me.fallenUntil = now + R.fallS;
      me.grip = 0;
      me.hand = null;
      this.lift(me, -R.slide);
      this.tally.count(slot, 'umfaller');
      return { type: 'fall', slot };
    }
    const swing = Math.min(1, (now - me.pulledAt) / R.pullS);
    const clean = hand !== me.hand;
    me.grip = clean && swing > 0.5 ? Math.min(R.gripMax, me.grip + 1) : 0;
    me.hand = hand;
    me.pulledAt = now;
    if (!clean) return { type: 'slip', slot };
    if (me.grip === R.gripMax) this.tally.count(slot, 'griff');
    this.lift(me, R.gain * swing * swing * (1 + me.grip * R.gripStep));
    if (me.height < (R.sizes[me.turnip] ?? 0)) return { type: 'pull', slot };
    return this.pop(me, now);
  }

  step(dt: number): RuebenEvent[] {
    if (this.finished) return [];
    const events: RuebenEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    for (const me of this.pullers) {
      const { slot, tug } = me;
      const passed = (at: number) => now >= at && now - dt < at;
      if (passed(tug.from - RUEBEN_RULES.warnS)) events.push({ type: 'warn', slot });
      if (passed(tug.from)) events.push({ type: 'tug', slot });
      if (now >= tug.until) {
        me.tug = this.plan(tug.id + 1, now);
        me.pulledAt = Math.max(me.pulledAt, now - RUEBEN_RULES.pullS);
      }
      const waiting = now >= tug.from - RUEBEN_RULES.warnS;
      if (!waiting && now - me.pulledAt > RUEBEN_RULES.gripS) me.grip = 0;
    }
    return events;
  }

  private lift(me: Puller, by: number): void {
    const before = me.height;
    me.height = Math.max(0, Math.min(RUEBEN_RULES.sizes[me.turnip] ?? 0, before + by));
    const done = RUEBEN_RULES.sizes.slice(0, me.turnip).reduce((sum, size) => sum + size, 0);
    this.board.set(me.slot, Math.floor(done + me.height));
  }

  private pop(me: Puller, now: number): RuebenEvent {
    const { slot } = me;
    if (me.turnip === RUEBEN_RULES.sizes.length - 1) {
      this.winner = slot;
      return { type: 'done', slot };
    }
    me.turnip++;
    me.height = 0;
    me.grip = 0;
    me.hand = null;
    me.downUntil = now + RUEBEN_RULES.popS;
    me.tug = this.plan(me.tug.id + 1, me.downUntil);
    return { type: 'pop', slot };
  }

  private plan(id: number, start: number): Puller['tug'] {
    const { calmS, warnS, tugS } = RUEBEN_RULES;
    const between = ([low, high]: readonly [number, number]) =>
      low + this.rng.next() * (high - low);
    const from = start + between(calmS) + warnS;
    return { id, from, until: from + between(tugS) };
  }
}
