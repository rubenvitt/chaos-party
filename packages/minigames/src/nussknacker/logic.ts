/**
 * Logik von Nussknacker (rein, MG-110): Jeder hat eine eigene Schale mit Nüssen und Steinen, die Zahl
 * der Steine steht dran. Die wievielte Nuss einer Schale so viel wert. Der erste Stein lockert den
 * Zahn, beim zweiten ist der Topf weg, die Hälfte davon bekommt der Letzte.
 */
import { MatchRules, RiskBank, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const NUSS_RULES = {
  bowl: 11,
  /** So viele Steine kann eine Schale haben. */
  stones: [2, 5],
  crackS: 0.42,
  bankS: 0.95,
  painS: 1.9,
  finaleS: 11,
} as const;
const R = NUSS_RULES;

export interface Bowl {
  readonly slot: Slot;
  /** Steine laut Etikett. */
  stones: number;
  /** Was noch in der Schale liegt (`true` = Stein), das letzte kommt als Nächstes dran. */
  rest: boolean[];
  nuts: number;
  /** Schon auf einen Stein gebissen. */
  loose: boolean;
  readyAt: number;
  painUntil: number;
  serial: number;
  /** Hat schon einmal geknackt; wer nur zuschaut, bekommt keine Nüsse geschenkt. */
  active: boolean;
}

export type NussEvent =
  | { readonly type: 'crack'; readonly bowl: Bowl; readonly points: number }
  | { readonly type: 'stone'; readonly bowl: Bowl }
  | {
      readonly type: 'ouch';
      readonly bowl: Bowl;
      readonly lost: number;
      readonly gift: { readonly to: Slot; readonly nuts: number } | null;
    }
  | { readonly type: 'bank'; readonly bowl: Bowl; readonly nuts: number }
  | { readonly type: 'bowl'; readonly bowl: Bowl };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'zahn', min: 2, text: (name, n) => `${name} muss ${n}× zum Zahnarzt.` },
  {
    kind: 'top',
    stat: 'topf',
    min: 15,
    text: (name, n) => `${name} sichert ${n} Nüsse auf einmal.`,
  },
  { kind: 'top', stat: 'finder', min: 8, text: (name, n) => `${name} sammelt ${n} fremde Nüsse.` },
];

export class NussLogic extends MatchRules<'zahn' | 'topf' | 'finder'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly bank: RiskBank;
  readonly bowls: Bowl[];

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs, R.finaleS);
    this.bank = new RiskBank(slots, this.board);
    this.bowls = slots.map((slot) => {
      const start = {
        rest: [],
        nuts: 0,
        loose: false,
        readyAt: 0,
        painUntil: 0,
        serial: 0,
        active: false,
      };
      return this.refill({ slot, stones: 0, ...start });
    });
  }

  bowl(slot: Slot): Bowl | undefined {
    return this.bowls.find((bowl) => bowl.slot === slot);
  }

  /** Was die nächste gute Nuss bringt. */
  worth(bowl: Bowl): number {
    return (bowl.nuts + 1) * (this.clock.finale ? 2 : 1);
  }

  /** Wie wahrscheinlich als Nächstes ein Stein kommt. */
  danger(bowl: Bowl): number {
    const left = bowl.stones - (bowl.loose ? 1 : 0);
    return bowl.rest.length > 0 ? left / bowl.rest.length : 0;
  }

  crack(slot: Slot): NussEvent | null {
    const bowl = this.bowl(slot);
    const now = this.clock.time;
    if (!bowl || this.finished || now < bowl.readyAt || bowl.rest.length === 0) return null;
    bowl.readyAt = now + R.crackS;
    bowl.active = true;
    if (!bowl.rest.pop()) {
      const points = this.worth(bowl);
      bowl.nuts++;
      this.bank.add(slot, points);
      return { type: 'crack', bowl, points };
    }
    if (!bowl.loose) {
      bowl.loose = true;
      return { type: 'stone', bowl };
    }
    const lost = this.bank.bust(slot);
    this.tally.count(slot, 'zahn');
    bowl.painUntil = now + R.painS;
    bowl.readyAt = bowl.painUntil;
    return { type: 'ouch', bowl, lost, gift: this.roll(slot, Math.floor(lost / 2)) };
  }

  secure(slot: Slot): NussEvent | null {
    const bowl = this.bowl(slot);
    const now = this.clock.time;
    if (!bowl || this.finished || now < bowl.readyAt || this.bank.pot(slot) <= 0) return null;
    const nuts = this.bank.bank(slot);
    this.tally.peak(slot, 'topf', nuts);
    this.refill(bowl);
    bowl.readyAt = now + R.bankS;
    return { type: 'bank', bowl, nuts };
  }

  step(dt: number): NussEvent[] {
    if (this.finished) return [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: NussEvent[] = [];
    for (const bowl of this.bowls) {
      if (bowl.painUntil > 0 && now >= bowl.painUntil) {
        bowl.painUntil = 0;
        events.push({ type: 'bowl', bowl: this.refill(bowl) });
      }
    }
    return events;
  }

  /** Die Hälfte kullert zu dem mit dem kleinsten Vorrat (nie zu sich selbst). */
  private roll(from: Slot, nuts: number): { to: Slot; nuts: number } | null {
    const others = this.bowls
      .filter(({ slot, active }) => active && slot !== from)
      .map(({ slot }) => slot);
    const least = Math.min(...others.map((slot) => this.board.get(slot)));
    const poor = others.filter((slot) => this.board.get(slot) === least);
    if (nuts <= 0 || poor.length === 0) return null;
    const to = this.rng.pick(poor);
    this.board.add(to, nuts);
    this.tally.count(to, 'finder', nuts);
    return { to, nuts };
  }

  private refill(bowl: Bowl): Bowl {
    const [min, max] = R.stones;
    const stones = this.rng.int(min, max);
    const rest = Array.from({ length: R.bowl }, (_, index) => index < stones);
    for (let n = rest.length - 1; n > 0; n--) {
      const other = Math.floor(this.rng.next() * (n + 1));
      [rest[n], rest[other]] = [rest[other] ?? false, rest[n] ?? false];
    }
    return Object.assign(bowl, { stones, rest, nuts: 0, loose: false, serial: bowl.serial + 1 });
  }
}
