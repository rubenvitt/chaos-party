/**
 * Logik der Hängebrücke (rein, MG-226): Die Brücke schwingt wie eine Schaukel. Wer sich in der
 * Mitte des Schwungs gegen die Bewegung lehnt, bremst sie; wer sich mit ihr lehnt oder daneben
 * drückt, schaukelt sie auf. Je wilder sie schwingt, desto mehr Punkte bringt das Bremsen. Karren
 * rollen hinüber und verlieren Melonen, solange es zu wild ist. Was ankommt, zählt für alle.
 */
import {
  BeatClock,
  CoopRules,
  gradeOf,
  LagTrim,
  type Grade,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const BRIDGE_RULES = {
  /** Sekunden von Mitte zu Mitte, am Anfang und am Ende. */
  half: [1.12, 0.82],
  firstS: 1.6,
  /** Schwung (0–1): Anfang, Grenzen und wie schnell er von selbst wächst (je s). */
  swing: 0.4,
  calm: 0.14,
  grow: 0.05,
  gustEvery: 5.5,
  gust: 0.36,
  /** Bremswirkung aller zusammen je Durchgang; wer döst, zählt kaum als Gewicht. */
  brake: 0.19,
  dozing: 0.1,
  /** Falsches Lehnen schaukelt auf. */
  rock: 0.03,
  /** Punkte je Treffer, dazu bis zu `wild` bei vollem Schwung. */
  points: { perfect: 2, good: 1 } satisfies Record<Grade, number>,
  wild: { perfect: 5, good: 3 } satisfies Record<Grade, number>,
  dizzyS: 0.5,
  melons: 5,
  cartEvery: 6,
  cartS: 5,
  /** Ab diesem Schwung fallen Melonen, so oft (s). */
  spillFrom: 0.46,
  spillS: 0.62,
} as const;

export type Lean = 'a' | 'b';

export interface Crosser {
  readonly slot: Slot;
  /** Letzter entschiedener Durchgang. */
  done: number;
  lean: Lean | null;
  leanAt: number;
  dizzyUntil: number;
}

export interface Cart {
  readonly id: number;
  readonly from: number;
  melons: number;
  spillAt: number;
}

export type BridgeEvent =
  | {
      readonly type: 'brake';
      readonly who: Crosser;
      readonly grade: Grade;
      readonly points: number;
    }
  | { readonly type: 'rock'; readonly who: Crosser }
  | { readonly type: 'gust' | 'beat' }
  | { readonly type: 'spill' | 'across'; readonly cart: Cart };

const HIGHLIGHTS: readonly HighlightRule[] = [
  {
    kind: 'top',
    stat: 'genau',
    min: 5,
    text: (name, n) => `${name} lehnt sich ${n}× genau richtig.`,
  },
  { kind: 'top', stat: 'wild', min: 2, text: (name, n) => `${name} bremst ${n}× mitten im Sturm.` },
  {
    kind: 'top',
    stat: 'schaukel',
    min: 4,
    text: (name, n) => `${name} schaukelt ${n}× kräftig mit.`,
  },
];

/** Wohin man sich lehnt, um Durchgang `count` zu bremsen: gerade schwingt sie nach rechts. */
export const against = (count: number): Lean => (count % 2 === 0 ? 'a' : 'b');

export class BridgeLogic extends CoopRules<'genau' | 'wild' | 'schaukel'> {
  protected readonly highlightRules = HIGHLIGHTS;
  protected override readonly sharedName = 'Melonen';
  protected readonly goals = [
    [5, 13, 22],
    [5, 14, 23],
    [5, 14, 25],
  ] as const;
  readonly crossers: readonly Crosser[];
  readonly lag = new LagTrim();
  /** Ein Schlag je Durchgang durch die Mitte. */
  readonly beat = new BeatClock(BRIDGE_RULES.half[0], BRIDGE_RULES.firstS);
  readonly carts: Cart[] = [];
  swing: number = BRIDGE_RULES.swing;
  private across = 0;
  private gustAt: number = BRIDGE_RULES.gustEvery;
  private cartAt = 2;
  private nextId = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.crossers = slots.map((slot) => ({
      ...{ slot, done: -1, lean: null },
      ...{ leanAt: -9, dizzyUntil: 0 },
    }));
  }

  get shared(): number {
    return this.across;
  }

  crosser(slot: Slot): Crosser | undefined {
    return this.crossers.find((who) => who.slot === slot);
  }

  /** Auslenkung −1 (links) bis 1 (rechts). */
  get angle(): number {
    const { count } = this.beat;
    if (count < 0) return -this.swing * Math.sin(Math.PI * (1 - this.beat.phase(this.clock.time)));
    return (
      this.swing * Math.sin(Math.PI * this.beat.phase(this.clock.time)) * (count % 2 === 0 ? 1 : -1)
    );
  }

  /** So viele Personen teilen sich das Bremsen. */
  private get weight(): number {
    return this.slots.reduce((sum, slot) => sum + (this.awake(slot) ? 1 : BRIDGE_RULES.dozing), 0);
  }

  press(slot: Slot, lean: Lean): BridgeEvent | null {
    const R = BRIDGE_RULES;
    const who = this.crosser(slot);
    const now = this.clock.time;
    if (!who || now < who.dizzyUntil) return null;
    this.stir(slot);
    Object.assign(who, { lean, leanAt: now });
    const { count, lastAt, nextAt } = this.beat;
    const off = (at: number) => Math.abs(this.lag.offset(slot, now, at));
    const isNext = count <= who.done || off(nextAt) < off(lastAt);
    const [pass, at] = isNext ? [count + 1, nextAt] : [count, lastAt];
    // Vor dem ersten Durchgang darf man die Knöpfe ausprobieren.
    if (pass < 0 || pass <= who.done || (count < 0 && off(at) > 0.4)) return null;
    const grade = gradeOf(off(at));
    this.lag.learn(slot, now, at);
    if (!grade || lean !== against(pass)) {
      if (grade) who.done = pass;
      who.dizzyUntil = now + R.dizzyS;
      this.swing = Math.min(1, this.swing + R.rock);
      this.tally.count(slot, 'schaukel');
      return { type: 'rock', who };
    }
    who.done = pass;
    const wild = Math.max(0, (this.swing - R.calm) / (1 - R.calm));
    const points = R.points[grade] + Math.round(R.wild[grade] * wild);
    this.swing = Math.max(
      R.calm,
      this.swing - (R.brake / this.weight) * (grade === 'perfect' ? 1 : 0.6),
    );
    this.board.add(slot, points);
    if (grade === 'perfect') this.tally.count(slot, 'genau');
    if (wild > 0.5) this.tally.count(slot, 'wild');
    return { type: 'brake', who, grade, points };
  }

  step(dt: number): BridgeEvent[] {
    if (this.finished) return [];
    const R = BRIDGE_RULES;
    this.clock.tick(dt);
    const now = this.clock.time;
    const events: BridgeEvent[] = [];
    if (this.beat.tick(now)) {
      const [slow, fast] = R.half;
      this.beat.interval = slow + (fast - slow) * this.clock.progress;
      events.push({ type: 'beat' });
    }
    this.swing = Math.min(1, this.swing + R.grow * dt);
    if (now >= this.gustAt) {
      this.gustAt = now + R.gustEvery * (0.8 + this.rng.next() * 0.4);
      this.swing = Math.min(1, this.swing + R.gust);
      events.push({ type: 'gust' });
    }
    if (now >= this.cartAt && this.clock.fitsBeforeEnd(R.cartS)) {
      this.cartAt = now + R.cartEvery;
      this.carts.push({ id: this.nextId++, from: now, melons: R.melons, spillAt: now + R.spillS });
    }
    for (const cart of [...this.carts]) {
      if (now >= cart.from + R.cartS) {
        this.carts.splice(this.carts.indexOf(cart), 1);
        this.across += cart.melons;
        events.push({ type: 'across', cart });
      } else if (this.swing < R.spillFrom)
        cart.spillAt = Math.max(cart.spillAt, now + R.spillS * 0.5);
      else if (now >= cart.spillAt && cart.melons > 0) {
        cart.melons--;
        cart.spillAt = now + R.spillS;
        events.push({ type: 'spill', cart });
      }
    }
    return events;
  }
}
