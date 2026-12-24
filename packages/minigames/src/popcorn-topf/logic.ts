/**
 * Logik von Popcorn-Topf (rein, MG-047): Der Topf wirft in Schüben, jeder Korb bekommt je Schub
 * gleich viele gute und verkohlte Körner in eigener Reihenfolge. Offen (A gehalten) landet alles im
 * Korb, erst beim Schließen zählt es.
 */
import { MatchRules, SIGNAL_GRACE_S, type HighlightRule } from '@chaos-party/minigame-kit';
import type { MinigameRng, Slot } from '@chaos-party/minigame-sdk';

export const POPCORN_RULES = {
  flightS: 1.2,
  /** Von Anfang bis Ende: Abstand der Körner im Schub, Pause zwischen Schüben (s). */
  spacingS: [0.42, 0.29],
  pauseS: [0.7, 0.35],
  perBurst: [4, 7],
  /** Chance je Schub auf ein goldenes Korn (höchstens eins). */
  goldChance: 0.35,
  gold: 3,
  bonusFrom: 6,
  bonus: 3,
  /** Nach dem Schließen klemmt der Deckel kurz; nach Kohle muss gelüftet werden. */
  lidS: 0.3,
  smokeS: 1,
} as const;

export type KernelKind = 'gut' | 'gold' | 'kohle';

export interface Kernel {
  readonly id: number;
  readonly slot: Slot;
  readonly kind: KernelKind;
  readonly popAt: number;
  readonly landAt: number;
}

export interface Basket {
  readonly slot: Slot;
  held: boolean;
  /** Was im offenen Korb liegt, zählt noch nicht. */
  loose: number;
  readyAt: number;
  smokeUntil: number;
}

export interface PopcornEvent {
  readonly type: 'pop' | 'catch' | 'bounce' | 'smoke' | 'bank';
  readonly slot: Slot;
  readonly kind?: KernelKind;
  readonly amount?: number;
}

const HIGHLIGHTS: readonly HighlightRule[] = [
  { kind: 'top', stat: 'ladung', min: 6, text: (name, n) => `${name} sichert ${n} auf einmal.` },
  { kind: 'top', stat: 'kohle', min: 3, text: (name, n) => `${name} fängt ${n}× Kohle.` },
  { kind: 'top', stat: 'gold', min: 2, text: (name, n) => `${name} fängt ${n} goldene Körner.` },
];

export class PopcornLogic extends MatchRules<'ladung' | 'kohle' | 'gold'> {
  protected readonly highlightRules = HIGHLIGHTS;
  readonly baskets: Basket[];
  /** Körner in der Luft und die, die noch springen werden, nach Landezeit. */
  kernels: Kernel[] = [];
  private announced = 0;
  private serial = 0;
  private burst = 0;
  private burstAt = 0.4;

  constructor(slots: readonly Slot[], rng: MinigameRng, timeLimitMs: number) {
    super(slots, rng, timeLimitMs);
    this.baskets = slots.map((slot) => {
      return { slot, held: false, loose: 0, readyAt: 0, smokeUntil: 0 };
    });
  }

  basket(slot: Slot): Basket | undefined {
    return this.baskets.find((basket) => basket.slot === slot);
  }

  isOpen(basket: Basket): boolean {
    return basket.held && this.clock.time >= basket.readyAt;
  }

  /** Körner, die für `slot` sichtbar unterwegs sind. */
  incoming(slot: Slot): Kernel[] {
    const now = this.clock.time;
    return this.kernels.filter((kernel) => kernel.slot === slot && kernel.popAt <= now);
  }

  open(slot: Slot): null {
    const basket = this.basket(slot);
    if (basket && !this.finished) basket.held = true;
    return null;
  }

  close(slot: Slot): PopcornEvent | null {
    const basket = this.basket(slot);
    if (!basket?.held || this.finished) return null;
    const wasOpen = this.isOpen(basket);
    basket.held = false;
    if (wasOpen) basket.readyAt = this.clock.time + POPCORN_RULES.lidS;
    return this.bank(basket);
  }

  step(dt: number): PopcornEvent[] {
    if (this.finished) return [];
    const events: PopcornEvent[] = [];
    this.clock.tick(dt);
    const now = this.clock.time;
    if (now >= this.burstAt) this.cook();
    for (const kernel of this.kernels) {
      if (kernel.id < this.announced || kernel.popAt > now) continue;
      this.announced = kernel.id + 1;
      events.push({ type: 'pop', slot: kernel.slot, kind: kernel.kind });
    }
    this.kernels = this.kernels.filter((kernel) => {
      const basket = this.basket(kernel.slot);
      if (kernel.landAt > now || !basket) return true;
      const event = this.land(kernel, basket, now);
      if (event) events.push(event);
      return event === null;
    });
    if (this.clock.expired) {
      for (const basket of this.baskets) {
        const event = this.bank(basket);
        if (event) events.push(event);
      }
    }
    return events;
  }

  /**
   * Landung mit Nachfrist (`SIGNAL_GRACE_S`) zugunsten der Person, damit eine langsame Leitung
   * reicht: Gutes zählt auch, wenn der Korb gleich noch aufgeht, Kohle nur, wenn er offen bleibt.
   * `null` = noch offen.
   */
  private land(kernel: Kernel, basket: Basket, now: number): PopcornEvent | null {
    const { slot, kind } = kernel;
    const open = this.isOpen(basket);
    const late = now >= kernel.landAt + SIGNAL_GRACE_S;
    const undecided = kind === 'kohle' ? open : !open;
    if (undecided && !late) return null;
    if (!open) return { type: 'bounce', slot, kind };
    if (kind === 'kohle') {
      basket.loose = 0;
      basket.readyAt = basket.smokeUntil = now + POPCORN_RULES.smokeS;
      this.tally.count(slot, 'kohle');
      return { type: 'smoke', slot };
    }
    basket.loose += kind === 'gold' ? POPCORN_RULES.gold : 1;
    if (kind === 'gold') this.tally.count(slot, 'gold');
    return { type: 'catch', slot, kind };
  }

  private bank(basket: Basket): PopcornEvent | null {
    const { loose, slot } = basket;
    if (loose === 0) return null;
    const { bonusFrom, bonus } = POPCORN_RULES;
    const amount = loose + (loose >= bonusFrom ? bonus : 0);
    basket.loose = 0;
    this.board.add(slot, amount);
    this.tally.peak(slot, 'ladung', amount);
    return { type: 'bank', slot, amount };
  }

  /** Nächster Schub: gleiche Mischung für alle, je Korb anders gereiht. */
  private cook(): void {
    const R = POPCORN_RULES;
    const { progress, limitS } = this.clock;
    const mix = ([from, to]: readonly [number, number]) => from + (to - from) * progress;
    const count = Math.round(mix(R.perBurst));
    // Der erste Schub ist sauber, später sind es ein bis zwei verkohlte.
    const burnt = this.burst === 0 ? 0 : 1 + (this.rng.next() < progress ? 1 : 0);
    const golden = this.rng.next() < R.goldChance;
    const kinds = Array.from({ length: count }, (_, index): KernelKind => {
      if (index < burnt) return 'kohle';
      return golden && index === burnt ? 'gold' : 'gut';
    });
    const spacing = mix(R.spacingS);
    const fresh: Omit<Kernel, 'id'>[] = [];
    for (const slot of this.slots) {
      const order = [...kinds].sort(() => this.rng.next() - 0.5);
      for (const [index, kind] of order.entries()) {
        const popAt = this.burstAt + index * spacing;
        const landAt = popAt + R.flightS;
        if (landAt < limitS - 0.3) fresh.push({ slot, kind, popAt, landAt });
      }
    }
    fresh.sort((a, b) => a.popAt - b.popAt);
    for (const kernel of fresh) this.kernels.push({ id: this.serial++, ...kernel });
    this.burst++;
    this.burstAt += count * spacing + mix(R.pauseS);
  }
}
