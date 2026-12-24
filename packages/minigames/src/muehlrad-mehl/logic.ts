/**
 * Logik von Mühlrad-Mehl (rein, MG-053): Ein kurzer Druck mahlt eine Portion, ein langer bindet den
 * Sack zu. Wie viel eine Portion wiegt, bestimmt das Mühlrad, für alle gleich. Volle Säcke rieseln,
 * überfüllte platzen. Wer zuerst genug Mehl im Trockenen hat, beendet das Rennen.
 */
import { Deck, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const MEHL_RULES = {
  /** Kürzer gehalten = mahlen; danach dauert das Zubinden (s). */
  tapS: 0.24,
  tieS: 0.8,
  /** So lange braucht der Mahlstein für eine ganze Portion. */
  grindS: 0.34,
  /** Kilo je Portion bei langsamem, mittlerem und schnellem Rad, dazu ± Streuung. */
  flow: [6, 11, 17],
  spread: 0.3,
  /** Das Rad wechselt sein Tempo (s, von bis). */
  gearS: [2.2, 4],
  burst: 100,
  /** Ab hier rieselt es, je voller desto schneller (Anteil je Sekunde). */
  trickleFrom: 75,
  tricklePerS: 0.5,
  /** Zu leichte Säcke nimmt der Müller nicht. */
  minKg: 40,
  plumpFrom: 90,
  plumpBonus: 25,
  sweepS: 1.1,
  goal: 700,
} as const;

export type Gear = 0 | 1 | 2;

export interface Miller {
  readonly slot: Slot;
  fill: number;
  /** Seit wann A unten ist. */
  pressedAt: number | null;
  groundAt: number;
  sweepUntil: number;
  sacks: number;
}

export interface MehlEvent {
  readonly type: 'gear' | 'grind' | 'tie' | 'light' | 'burst' | 'goal';
  readonly slot?: Slot;
  readonly amount?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'prall', min: 3, text: (name, n) => `${name} bindet ${n} pralle Säcke.` },
  { kind: 'top', stat: 'platz', min: 2, text: (name, n) => `Bei ${name} platzen ${n} Säcke.` },
  { kind: 'top', stat: 'schwer', min: 97, text: (name, n) => `${name} wagt einen ${n}-Kilo-Sack.` },
];

export class MehlLogic extends MatchRules<'prall' | 'platz' | 'schwer'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly millers: Miller[];
  gear: Gear = 1;
  winner: Slot | null = null;
  private gearAt = 2.5;
  private readonly gears: Deck<Gear>;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.gears = new Deck<Gear>([0, 1, 2], rng);
    this.millers = slots.map((slot) => {
      return { slot, fill: 0, pressedAt: null, groundAt: -1, sweepUntil: 0, sacks: 0 };
    });
  }

  override get finished(): boolean {
    return this.winner !== null || super.finished;
  }

  miller(slot: Slot): Miller | undefined {
    return this.millers.find((miller) => miller.slot === slot);
  }

  /** Wie weit der Knoten ist (0 = noch nicht angefangen, 1 = zu). */
  knot(miller: Miller): number {
    if (miller.pressedAt === null) return 0;
    const held = this.clock.time - miller.pressedAt - MEHL_RULES.tapS;
    return Math.max(0, Math.min(1, held / MEHL_RULES.tieS));
  }

  press(slot: Slot): null {
    const me = this.miller(slot);
    const now = this.clock.time;
    if (me && !this.finished && now >= me.sweepUntil) me.pressedAt = now;
    return null;
  }

  /** Losgelassen: kurz gehalten mahlt, länger gehalten lässt den halben Knoten wieder aufgehen. */
  release(slot: Slot): MehlEvent | null {
    const me = this.miller(slot);
    if (!me || me.pressedAt === null || this.finished) return null;
    const now = this.clock.time;
    const held = now - me.pressedAt;
    me.pressedAt = null;
    return held < MEHL_RULES.tapS ? this.grind(me, now) : null;
  }

  step(dt: number): MehlEvent[] {
    if (this.finished) return [];
    const R = MEHL_RULES;
    const events: MehlEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.gearAt) {
      const last = this.gear;
      while (this.gear === last) this.gear = this.gears.draw();
      this.gearAt = now + R.gearS[0] + this.rng.next() * (R.gearS[1] - R.gearS[0]);
      events.push({ type: 'gear' });
    }
    for (const me of this.millers) {
      if (this.knot(me) >= 1) events.push(this.tie(me));
      else if (me.fill > R.trickleFrom && this.knot(me) === 0) {
        me.fill -= (me.fill - R.trickleFrom) * R.tricklePerS * dt;
      }
    }
    return events;
  }

  private grind(me: Miller, now: number): MehlEvent {
    const R = MEHL_RULES;
    const share = Math.min(1, (now - me.groundAt) / R.grindS);
    const swing = 1 + (this.rng.next() * 2 - 1) * R.spread;
    const amount = R.flow[this.gear] * swing * share * share;
    me.groundAt = now;
    me.fill += amount;
    if (me.fill <= R.burst) return { type: 'grind', slot: me.slot, amount };
    me.fill = 0;
    me.sweepUntil = now + R.sweepS;
    this.tally.count(me.slot, 'platz');
    return { type: 'burst', slot: me.slot };
  }

  private tie(me: Miller): MehlEvent {
    const R = MEHL_RULES;
    const { slot, fill } = me;
    me.pressedAt = null;
    if (fill < R.minKg) return { type: 'light', slot };
    const plump = fill >= R.plumpFrom;
    const amount = Math.round(fill) + (plump ? R.plumpBonus : 0);
    if (plump) this.tally.count(slot, 'prall');
    this.tally.peak(slot, 'schwer', Math.round(fill));
    me.fill = 0;
    me.sacks++;
    if (this.board.add(slot, amount) < R.goal) return { type: 'tie', slot, amount };
    this.winner = slot;
    return { type: 'goal', slot, amount };
  }
}
