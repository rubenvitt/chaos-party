/**
 * Logik von Pizza-Band (rein, MG-155): ein Rundband mit gleich verteilten Pizzen, das immer
 * schneller läuft. Vor jedem Platz ist eine Wurfstelle; der Belag braucht eine feste Flugzeit und
 * trifft die Pizza, die dann dort liegt. Trifft er das leere Band, ist er nur weg.
 */
import {
  Flights,
  MatchRules,
  OrderBook,
  OrderDesk,
  type HighlightRule,
} from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const PIZZA_RULES = {
  toppings: 5,
  pizzas: 7,
  radius: 3.5,
  /** Bandtempo am Anfang und am Ende (rad/s). */
  spin: [0.42, 0.78],
  flightS: 0.45,
  /** So weit neben der Mitte (rad) trifft man die Pizza noch. */
  hit: 0.3,
  /** Danach liegt neuer Belag in der Hand (s). */
  refillS: 0.7,
  /** Eine fertige Pizza verlässt das Band; so lange bleibt der Platz leer (s). */
  gapS: 0.9,
  topping: 2,
  finish: 4,
  wrong: 3,
} as const;

const R = PIZZA_RULES;
const TURN = Math.PI * 2;

export interface Pizza {
  readonly index: number;
  readonly desk: OrderDesk;
  /** Liegt ab dann (wieder) auf dem Band. */
  freshAt: number;
}

export interface Baker {
  readonly slot: Slot;
  /** Winkel des Platzes am Band. */
  readonly angle: number;
  /** Belag in der linken und rechten Hand. */
  readonly hands: [number, number];
  readonly readyAt: [number, number];
}

export interface PizzaEvent {
  readonly type: 'throw' | 'top' | 'finish' | 'wrong' | 'miss';
  readonly slot: Slot;
  readonly kind: number;
  /** Winkel am Band, an dem es passiert. */
  readonly angle: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'fertig', min: 3, text: (n, c) => `${n} macht ${c} Pizzen fertig.` },
  { kind: 'top', stat: 'falsch', min: 3, text: (n, c) => `${n} erfindet ${c} neue Pizzen.` },
];

/** Winkel auf −π … π. */
export function around(angle: number): number {
  return angle - TURN * Math.round(angle / TURN);
}

export class PizzaLogic extends MatchRules<'fertig' | 'falsch'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly pizzas: Pizza[];
  readonly bakers: Baker[];
  readonly flights = new Flights<{ readonly kind: number; readonly hand: 0 | 1 }>();
  /** Drehung des Bands. */
  angle = 0;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    const plan = { kinds: R.toppings, size: (n: number) => (n === 0 ? 2 : 3) };
    this.pizzas = Array.from({ length: R.pizzas }, (_, index) => {
      return { index, desk: new OrderDesk(new OrderBook(rng, plan)), freshAt: 0 };
    });
    this.bakers = slots.map((slot, index) => ({
      slot,
      angle: ((index + 0.5) / slots.length) * TURN,
      hands: [this.draw(-1), this.draw(-1)],
      readyAt: [0, 0],
    }));
  }

  get speed(): number {
    const [from, to] = R.spin;
    return from + (to - from) * this.clock.progress;
  }

  baker(slot: Slot): Baker | undefined {
    return this.bakers.find((baker) => baker.slot === slot);
  }

  /** Wo Pizza `index` gerade liegt (rad). */
  place(index: number): number {
    return around((index / R.pizzas) * TURN + this.angle);
  }

  /** A = linke Hand (0), B = rechte Hand (1). */
  toss(slot: Slot, hand: 0 | 1): PizzaEvent | null {
    const baker = this.baker(slot);
    const now = this.clock.time;
    if (!baker || this.finished || now < baker.readyAt[hand]) return null;
    const kind = baker.hands[hand];
    this.flights.launch(slot, now, R.flightS, { kind, hand });
    baker.readyAt[hand] = now + R.refillS;
    baker.hands[hand] = this.draw(kind);
    return { type: 'throw', slot, kind, angle: baker.angle };
  }

  step(dt: number): PizzaEvent[] {
    if (this.finished) return [];
    const events: PizzaEvent[] = [];
    this.clock.tick(dt);
    this.angle += this.speed * dt;
    const now = this.clock.time;
    for (const { kind, slot } of this.flights.land(now)) {
      const angle = this.baker(slot)?.angle ?? 0;
      const pizza = this.pizzas.find(
        ({ freshAt, index }) =>
          now >= freshAt && Math.abs(around(this.place(index) - angle)) < R.hit,
      );
      events.push(this.land(slot, kind, angle, pizza));
    }
    return events;
  }

  private land(slot: Slot, kind: number, angle: number, pizza: Pizza | undefined): PizzaEvent {
    if (!pizza) return { type: 'miss', slot, kind, angle };
    const served = pizza.desk.serve(kind);
    if (served === 'falsch') {
      this.board.add(slot, -R.wrong);
      this.tally.count(slot, 'falsch');
      return { type: 'wrong', slot, kind, angle };
    }
    this.board.add(slot, served === 'fertig' ? R.topping + R.finish : R.topping);
    if (served === 'passt') return { type: 'top', slot, kind, angle };
    this.tally.count(slot, 'fertig');
    const now = this.clock.time;
    pizza.desk.next(now + R.gapS);
    pizza.freshAt = now + R.gapS;
    return { type: 'finish', slot, kind, angle };
  }

  private draw(not: number): number {
    const kind = Math.floor(this.rng.next() * (not < 0 ? R.toppings : R.toppings - 1));
    return not >= 0 && kind >= not ? kind + 1 : kind;
  }
}
