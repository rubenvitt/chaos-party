/**
 * Logik des Jonglier-Robos (rein, MG-078): Bälle fliegen von Hand zu Hand. Wer kurz vor der Landung
 * drückt, wirft weiter. Es werden immer mehr Bälle; Fehlgriffe sperren die Hand. Die Gummiente will
 * niemand fangen.
 */
import { LagTrim, MatchRules, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export type Hand = 0 | 1;

export const JONGLIER_RULES = {
  /** Ab dann fliegen so viele Bälle. */
  balls: [
    { from: 0, count: 1 },
    { from: 6, count: 2 },
    { from: 17, count: 3 },
    { from: 30, count: 4 },
  ],
  flightS: [1.3, 1.8],
  /** Abstand zweier Landungen in derselben Hand und überhaupt. */
  sameHandS: 0.55,
  anyHandS: 0.26,
  windowS: 0.18,
  perfectS: 0.06,
  jamS: 0.45,
  /** So lange wird auf einen verspäteten Druck gewartet. */
  lateS: 0.16,
  againS: 1,
  duckFromS: 9,
  duckEveryS: [4.5, 7],
  duckCost: 3,
  duckJamS: 1,
} as const;

export interface Flyer {
  readonly id: number;
  readonly duck: boolean;
  /** Kommt aus der Luke (`from` = null) oder von der anderen Hand. */
  from: Hand | null;
  hand: Hand;
  thrownAt: number;
  landsAt: number;
}

export interface Juggler {
  readonly slot: Slot;
  flyers: Flyer[];
  jamUntil: [number, number];
  /** Letzter Griff je Hand (für die Anzeige). */
  grabAt: [number, number];
  nextAt: number;
  duckAt: number;
  streak: number;
}

export type JonglierEvent =
  | {
      readonly type: 'catch';
      readonly slot: Slot;
      readonly hand: Hand;
      readonly points: number;
      readonly perfect: boolean;
    }
  | {
      readonly type: 'empty' | 'drop' | 'duck' | 'splat' | 'quack';
      readonly slot: Slot;
      readonly hand: Hand;
    };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'serie', min: 12, text: (n, c) => `${n} fängt ${c} Bälle am Stück.` },
  { kind: 'top', stat: 'ente', min: 1, text: (n, c) => `${n} drückt die Ente ${c}× zu fest.` },
  { kind: 'top', stat: 'platsch', min: 4, text: (n, c) => `${n} lässt ${c} Bälle fallen.` },
];

export class JonglierLogic extends MatchRules<'serie' | 'ente' | 'platsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly jugglers: Juggler[];
  readonly lag = new LagTrim();
  private serial = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.jugglers = slots.map((slot) => ({
      slot,
      flyers: [],
      jamUntil: [0, 0],
      grabAt: [-9, -9],
      nextAt: 0.2,
      duckAt: JONGLIER_RULES.duckFromS + this.between(JONGLIER_RULES.duckEveryS) / 2,
      streak: 0,
    }));
  }

  juggler(slot: Slot): Juggler | undefined {
    return this.jugglers.find((who) => who.slot === slot);
  }

  /** So viele Bälle soll gerade jeder haben. */
  get wanted(): number {
    const now = this.clock.time;
    return JONGLIER_RULES.balls.filter(({ from }) => now >= from).length;
  }

  grab(slot: Slot, hand: Hand): JonglierEvent | null {
    const who = this.juggler(slot);
    const now = this.clock.time;
    if (!who || this.finished || now < who.jamUntil[hand]) return null;
    const R = JONGLIER_RULES;
    who.grabAt[hand] = now;
    const near = who.flyers
      .filter((flyer) => flyer.hand === hand)
      .map((flyer) => ({ flyer, off: Math.abs(this.lag.offset(slot, now, flyer.landsAt)) }))
      .sort((a, b) => a.off - b.off)[0];
    if (near && !near.flyer.duck) this.lag.learn(slot, now, near.flyer.landsAt);
    if (!near || near.off > R.windowS) {
      who.jamUntil[hand] = now + R.jamS;
      this.pay(who, -1);
      return { type: 'empty', slot, hand };
    }
    const { flyer, off } = near;
    if (flyer.duck) {
      who.flyers = who.flyers.filter((other) => other !== flyer);
      who.jamUntil = [now + R.duckJamS, now + R.duckJamS];
      this.pay(who, -R.duckCost);
      this.tally.count(slot, 'ente');
      return { type: 'duck', slot, hand };
    }
    const balls = who.flyers.filter(({ duck }) => !duck).length;
    const perfect = off <= R.perfectS;
    const points = balls + (perfect ? 1 : 0);
    this.pay(who, points);
    who.streak++;
    this.tally.peak(slot, 'serie', who.streak);
    this.launch(who, flyer, hand);
    return { type: 'catch', slot, hand, points, perfect };
  }

  step(dt: number): JonglierEvent[] {
    if (this.finished) return [];
    const events: JonglierEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    const R = JONGLIER_RULES;
    for (const who of this.jugglers) {
      const { slot } = who;
      for (const flyer of who.flyers) {
        if (now < flyer.landsAt + R.windowS + R.lateS) continue;
        who.flyers = who.flyers.filter((other) => other !== flyer);
        events.push({ type: flyer.duck ? 'splat' : 'drop', slot, hand: flyer.hand });
        if (flyer.duck) continue;
        who.streak = 0;
        who.nextAt = Math.max(who.nextAt, now + R.againS);
        this.tally.count(slot, 'platsch');
      }
      const balls = who.flyers.filter(({ duck }) => !duck).length;
      if (balls < this.wanted && now >= who.nextAt) {
        this.enter(who, false);
        who.nextAt = now + 0.8;
      }
      if (now < who.duckAt) continue;
      events.push({ type: 'quack', slot, hand: this.enter(who, true).hand });
      who.duckAt = now + this.between(R.duckEveryS);
    }
    return events;
  }

  private pay(who: Juggler, points: number): void {
    this.board.set(who.slot, Math.max(0, this.board.get(who.slot) + points));
  }

  /** Neues Ding aus der Luke. */
  private enter(who: Juggler, duck: boolean): Flyer {
    const hand: Hand = this.rng.next() < 0.5 ? 0 : 1;
    const flyer = { id: this.serial++, duck, from: null, hand, thrownAt: 0, landsAt: 0 };
    who.flyers.push(flyer);
    this.time(who, flyer);
    return flyer;
  }

  private launch(who: Juggler, flyer: Flyer, from: Hand): void {
    flyer.from = from;
    flyer.hand = from === 0 ? 1 : 0;
    this.time(who, flyer);
  }

  /** Landezeit, die sich mit den anderen Bällen verträgt. */
  private time(who: Juggler, flyer: Flyer): void {
    const R = JONGLIER_RULES;
    flyer.thrownAt = this.clock.time;
    const others = who.flyers.filter((other) => other !== flyer);
    let landsAt = this.clock.time + this.between(R.flightS);
    const clashes = () =>
      others.some((other) => {
        const need = other.hand === flyer.hand ? R.sameHandS : R.anyHandS;
        return Math.abs(other.landsAt - landsAt) < need;
      });
    while (clashes()) landsAt += 0.06;
    flyer.landsAt = landsAt;
  }

  private between([from, to]: readonly [number, number]): number {
    return from + this.rng.next() * (to - from);
  }
}
