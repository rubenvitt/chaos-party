/**
 * Logik der Steinmännchen (rein, MG-072): Je Platz trägt eine Krähe Steine über dem eigenen Turm
 * hin und her. A lässt los, B stellt den Stein hochkant oder flach. Liegt der Schwerpunkt nicht mehr
 * über der Auflage, kippt alles darüber. Wind schiebt den Turm, je höher, desto mehr.
 */
import {
  balanceStack,
  landingY,
  MatchRules,
  restingOn,
  stackTop,
  type HighlightRule,
  type StackBlock,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const STEIN_RULES = {
  /** Steine: Breite und Höhe, flach liegend. */
  sizes: [
    [1.7, 0.42],
    [1.5, 0.5],
    [1.3, 0.55],
    [1.15, 0.62],
  ],
  rock: { x: 0, y: 0, w: 2.6, h: 0.3 },
  /** Krähe: Ausschlag, Dauer hin und zurück, Flughöhe über dem Turm. */
  swing: 1.25,
  swingS: 4.3,
  flapS: 0.62,
  above: 1.9,
  gravity: 14,
  nextS: 0.7,
  /** Nach einem Sturz ist die Krähe erst mal beleidigt. */
  sulkS: 1.4,
  /** Wind: Verschiebung des Schwerpunkts je Höheneinheit, Dauer, Vorwarnung. */
  sway: 0.045,
  windS: [4.5, 7],
  warnS: 1.5,
  /** Fallende Steine treibt der Wind zusätzlich ab. */
  drift: 1,
} as const;

export interface Stone extends StackBlock {
  readonly id: number;
  readonly look: number;
}

export interface Cairn {
  readonly slot: Slot;
  /** Unten der Fels, darauf die Steine. */
  stones: Stone[];
  /** Was die Krähe trägt (`null` = sie holt gerade einen). */
  held: { size: number; upright: boolean } | null;
  falling: (Stone & { vy: number }) | null;
  nextAt: number;
  readonly phase: number;
}

export interface Fallen {
  readonly stone: Stone;
  readonly side: 1 | -1;
}

export type SteinEvent =
  | { readonly type: 'turn' | 'drop' | 'land' | 'miss'; readonly slot: Slot; readonly y: number }
  | { readonly type: 'topple'; readonly slot: Slot; readonly y: number; readonly fallen: Fallen[] }
  | { readonly type: 'warn' | 'wind' };

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'hochkant', min: 4, text: (n, c) => `${n} stellt ${c} Steine hochkant.` },
  { kind: 'top', stat: 'sturz', min: 5, text: (n, c) => `${n} wirft ${c} Steine wieder ab.` },
];

/** Breite und Höhe eines getragenen Steins. */
export function stoneSize({ size, upright }: { size: number; upright: boolean }) {
  const [w, h] = STEIN_RULES.sizes[size] ?? STEIN_RULES.sizes[0];
  return upright ? { w: h, h: w } : { w, h };
}

export class SteinLogic extends MatchRules<'hochkant' | 'sturz'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly cairns: Cairn[];
  /** Wind jetzt (−1 … 1) und angekündigter nächster. */
  wind = 0;
  nextWind: number | null = null;
  private windAt: number;
  private serial = 1;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.cairns = slots.map((slot) => ({
      slot,
      stones: [{ ...STEIN_RULES.rock, id: 0, look: 0 }],
      held: { size: 0, upright: false },
      falling: null,
      nextAt: 0,
      phase: rng.next() * STEIN_RULES.swingS,
    }));
    this.windAt = this.gap();
  }

  cairn(slot: Slot): Cairn | undefined {
    return this.cairns.find((cairn) => cairn.slot === slot);
  }

  /** Wo die Krähe zur Zeit `at` fliegt: Sie flattert von Fleck zu Fleck und steht dort kurz. */
  crowX({ phase }: Cairn, at = this.clock.time): number {
    const { flapS, swing, swingS } = STEIN_RULES;
    const time = at + phase;
    const eased = time - (Math.sin((time / flapS) * Math.PI * 2) * flapS) / (Math.PI * 2);
    return Math.sin((eased / swingS) * Math.PI * 2) * swing;
  }

  crowY(cairn: Cairn): number {
    return stackTop(cairn.stones) + STEIN_RULES.above;
  }

  turn(slot: Slot): SteinEvent | null {
    const cairn = this.cairn(slot);
    if (!cairn?.held || this.finished) return null;
    cairn.held.upright = !cairn.held.upright;
    return { type: 'turn', slot, y: this.crowY(cairn) };
  }

  drop(slot: Slot): SteinEvent | null {
    const cairn = this.cairn(slot);
    if (!cairn?.held || cairn.falling || this.finished) return null;
    const size = stoneSize(cairn.held);
    const [x, y] = [this.crowX(cairn), this.crowY(cairn) - size.h];
    const look = cairn.held.size;
    if (cairn.held.upright) this.tally.count(slot, 'hochkant');
    cairn.falling = { ...size, x, y, id: this.serial++, look, vy: 0 };
    cairn.held = null;
    return { type: 'drop', slot, y };
  }

  step(dt: number): SteinEvent[] {
    if (this.finished) return [];
    const events: SteinEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    this.blow(now, events);
    for (const cairn of this.cairns) {
      if (cairn.falling) this.fall(cairn, dt, events);
      if (!cairn.held && !cairn.falling && now >= cairn.nextAt) {
        cairn.held = {
          size: Math.floor(this.rng.next() * STEIN_RULES.sizes.length),
          upright: false,
        };
      }
    }
    return events;
  }

  private blow(now: number, events: SteinEvent[]): void {
    const { warnS } = STEIN_RULES;
    if (this.nextWind === null && now >= this.windAt - warnS) {
      const way = this.wind === 0 ? this.rng.pick([-1, 1]) : -Math.sign(this.wind);
      this.nextWind = way * (0.5 + this.rng.next() * 0.5);
      events.push({ type: 'warn' });
    }
    if (now < this.windAt) return;
    this.wind = this.nextWind ?? 0;
    this.nextWind = null;
    this.windAt = now + this.gap();
    events.push({ type: 'wind' });
    for (const cairn of this.cairns) this.settle(cairn, events);
  }

  private fall(cairn: Cairn, dt: number, events: SteinEvent[]): void {
    const { falling, slot } = cairn;
    if (!falling) return;
    const R = STEIN_RULES;
    falling.vy -= R.gravity * dt;
    falling.y += falling.vy * dt;
    falling.x += this.wind * R.drift * dt;
    const ground = landingY(cairn.stones, falling.x, falling.w);
    if (falling.y > (ground ?? 0)) return;
    cairn.falling = null;
    cairn.nextAt = this.clock.time + R.nextS;
    if (ground === null) {
      cairn.nextAt = this.clock.time + R.sulkS;
      this.tally.count(slot, 'sturz');
      events.push({ type: 'miss', slot, y: 0 });
      return;
    }
    const { h, id, look, w, x } = falling;
    cairn.stones.push({ h, id, look, w, x, y: ground });
    events.push({ type: 'land', slot, y: ground });
    this.settle(cairn, events);
    this.board.set(slot, this.height(cairn));
  }

  /** Lässt kippen, was nicht hält, bis der Rest steht. */
  private settle(cairn: Cairn, events: SteinEvent[]): void {
    const fallen: Fallen[] = [];
    for (;;) {
      const { topples } = balanceStack(cairn.stones, this.wind * STEIN_RULES.sway);
      if (!topples || topples.block.id === 0) break;
      const gone = restingOn(cairn.stones, topples.block);
      fallen.push(...gone.map((stone) => ({ stone, side: topples.side })));
      cairn.stones = cairn.stones.filter((stone) => !gone.includes(stone));
    }
    if (fallen.length === 0) return;
    cairn.nextAt = Math.max(cairn.nextAt, this.clock.time + STEIN_RULES.sulkS);
    this.tally.count(cairn.slot, 'sturz', fallen.length);
    this.board.set(cairn.slot, this.height(cairn));
    events.push({ type: 'topple', slot: cairn.slot, y: stackTop(cairn.stones), fallen });
  }

  /** Höhe über dem Fels in cm. */
  private height({ stones }: Cairn): number {
    return Math.round((stackTop(stones) - STEIN_RULES.rock.h) * 20);
  }

  private gap(): number {
    const [from, to] = STEIN_RULES.windS;
    return from + this.rng.next() * (to - from);
  }
}
