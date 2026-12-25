/**
 * Bestellungen und Ablage-Stationen (rein, CHAOS-109, ADR-021 Nachtrag 20, Familie „Hektik-Küche &
 * Laden“): was eine Kundin will, was davon schon da ist, wie lange sie noch wartet und an welcher
 * Station jemand steht. Bestellungen sind Bildnummern, nie Text. Woher die Ware kommt, was sie
 * zählt und was bei falscher Ware passiert, schreibt jedes Spiel selbst. Bilder dazu: `OrderCards`
 * in `./babylon`.
 */
import type { MinigameRng } from '@chaos-party/minigame-sdk';
import { distance, type Point } from './geometry.ts';

export interface OrderPlan {
  /** Wie viele Sorten es gibt (Bildnummern 0 … kinds − 1). */
  readonly kinds: number;
  /** Wie viele Bilder die `n`-te Bestellung hat. */
  readonly size: (n: number) => number;
  /** Reihenfolge zählt (von unten nach oben), sonst ist sie egal. */
  readonly strict?: boolean;
  /** Dieselbe Sorte darf in einer Bestellung mehrmals vorkommen (Standard nein). */
  readonly repeat?: boolean;
  /** So lange wartet die Kundschaft (s); fehlt = beliebig lange. */
  readonly patienceS?: number;
}

/** Eine Bestellung zieht `size` Sorten; ohne `repeat` lauter verschiedene. */
export function drawOrder(rng: MinigameRng, plan: OrderPlan, n: number): number[] {
  const size = Math.min(plan.size(n), plan.repeat ? Infinity : plan.kinds);
  const rest = Array.from({ length: plan.kinds }, (_, kind) => kind);
  return Array.from({ length: size }, () => {
    const at = Math.floor(rng.next() * rest.length);
    return (plan.repeat ? rest[at] : rest.splice(at, 1)[0]) ?? 0;
  });
}

/** Dieselbe Folge von Bestellungen für alle Plätze: Glück bei der Kundschaft entscheidet nichts. */
export class OrderBook {
  private readonly drawn: (readonly number[])[] = [];

  constructor(
    private readonly rng: MinigameRng,
    readonly plan: OrderPlan,
  ) {}

  order(n: number): readonly number[] {
    while (this.drawn.length <= n) {
      let next = drawOrder(this.rng, this.plan, this.drawn.length);
      // Nie zweimal hintereinander dasselbe, sonst sieht man nicht, dass jemand Neues dran ist.
      const last = this.drawn.at(-1)?.join();
      for (let n = 0; n < 6 && next.join() === last; n++) {
        next = drawOrder(this.rng, this.plan, this.drawn.length);
      }
      this.drawn.push(next);
    }
    return this.drawn[n] ?? [];
  }
}

/** `passt` = liegt richtig, `fertig` = damit ist alles da, `falsch` = gehört nicht (jetzt) hinein. */
export type Served = 'passt' | 'fertig' | 'falsch';

/** Theke eines Platzes: die laufende Bestellung aus dem Buch und was davon schon da ist. */
export class OrderDesk {
  /** Nummer der laufenden Bestellung. */
  turn = 0;
  since = 0;
  wants: readonly number[];
  done: boolean[];

  constructor(readonly book: OrderBook) {
    this.wants = book.order(0);
    this.done = this.wants.map(() => false);
  }

  /** Nächste Kundin. */
  next(now: number): void {
    this.turn++;
    this.since = now;
    this.wants = this.book.order(this.turn);
    this.done = this.wants.map(() => false);
  }

  /** Was fehlt: bei fester Reihenfolge nur das nächste Bild. */
  get open(): number[] {
    const missing = this.wants.filter((_, index) => !this.done[index]);
    return this.book.plan.strict ? missing.slice(0, 1) : missing;
  }

  get count(): number {
    return this.done.filter(Boolean).length;
  }

  serve(kind: number): Served {
    if (!this.open.includes(kind)) return 'falsch';
    this.done[this.wants.findIndex((want, index) => want === kind && !this.done[index])] = true;
    return this.count === this.wants.length ? 'fertig' : 'passt';
  }

  /** Nimmt das zuletzt Gelegte wieder weg (bei fester Reihenfolge das oberste). */
  undo(): number | null {
    const last = this.done.lastIndexOf(true);
    if (last < 0) return null;
    this.done[last] = false;
    return this.wants[last] ?? null;
  }

  /** Geduld 1 … 0; ohne `patienceS` immer 1. */
  patience(now: number): number {
    const { patienceS } = this.book.plan;
    return patienceS === undefined ? 1 : Math.max(0, 1 - (now - this.since) / patienceS);
  }
}

/** Nächste Station in Reichweite (Kiste, Theke, Briefkasten), sonst `null`. */
export function stationAt<T extends Point>(
  stations: readonly T[],
  at: Point,
  reach: number,
): T | null {
  let best: T | null = null;
  let gap = reach;
  for (const station of stations) {
    const away = distance(station, at);
    if (away > gap) continue;
    gap = away;
    best = station;
  }
  return best;
}
