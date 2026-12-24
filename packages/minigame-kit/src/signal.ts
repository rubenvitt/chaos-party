/**
 * Signal-Ablauf mit Finten (rein, CHAOS-98, ADR-021 Nachtrag 9): Runden aus null bis mehreren
 * falschen Zeichen und einem echten am Schluss, dazu ein gemischter Stapel. Was ein Zeichen ist,
 * was es zählt und was ein Fehlstart kostet, schreibt jedes Spiel selbst.
 *
 * **Kein Wettrennen (EXP-005, EXP-016):** Der Ablauf meldet nur, wann ein Zeichen zu sehen ist,
 * nicht, wer zuerst reagiert hat. Die Zeichen stehen so lange, dass eine langsame Leitung reicht.
 */
import type { MinigameRng } from '@chaos-party/minigame-sdk';

/** So viel später (s) zählt eine Reaktion noch, wenn das Zeichen gerade verschwunden ist. */
export const SIGNAL_GRACE_S = 0.15;

export interface SignalRules<K extends string> {
  readonly real: K;
  readonly fakes: readonly K[];
  /** Höchstens so viele Finten vor dem echten Zeichen. */
  readonly maxFakes: number;
  /** Pause vor jedem Zeichen (s, von bis). */
  readonly gapS: readonly [number, number];
}

export interface Signal<K extends string> {
  readonly id: number;
  readonly kind: K;
  readonly real: boolean;
  readonly at: number;
  readonly until: number;
}

export class SignalPlan<K extends string> {
  private serial = 0;
  private lastFake: K | null = null;

  constructor(
    private readonly rules: SignalRules<K>,
    private readonly rng: MinigameRng,
  ) {}

  /** Eine Runde ab `startAt`, jedes Zeichen steht `showS`. Das letzte ist das echte. */
  round(startAt: number, showS: number): Signal<K>[] {
    const { real, maxFakes, gapS } = this.rules;
    const fakes = Math.floor(this.rng.next() * (maxFakes + 1));
    let from = startAt;
    return Array.from({ length: fakes + 1 }, (_, index) => {
      const at = from + gapS[0] + this.rng.next() * (gapS[1] - gapS[0]);
      from = at + showS;
      const isReal = index === fakes;
      const kind = isReal ? real : this.fake();
      return { id: this.serial++, kind, real: isReal, at, until: from };
    });
  }

  /** Finte, möglichst nicht zweimal dieselbe hintereinander. */
  private fake(): K {
    const { fakes } = this.rules;
    const fresh = fakes.filter((kind) => kind !== this.lastFake);
    this.lastFake = this.rng.pick(fresh.length > 0 ? fresh : fakes);
    return this.lastFake;
  }
}

/** Gemischter Stapel: Jede Karte kommt gleich oft, erst danach wird neu gemischt. */
export class Deck<T> {
  private rest: T[] = [];

  constructor(
    private readonly cards: readonly T[],
    private readonly rng: MinigameRng,
  ) {}

  draw(): T {
    if (this.rest.length === 0) this.rest = [...this.cards];
    const index = Math.floor(this.rng.next() * this.rest.length);
    return this.rest.splice(index, 1)[0] as T;
  }
}
